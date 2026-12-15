import assert from "node:assert/strict";
import { test } from "node:test";
import type { Reply } from "../src/api.ts";
import { dayNumber } from "../src/calendar.ts";
import { demoSummary } from "../src/demo.ts";
import { backoff, boot, HELLO_MS, REFRESH_MS, STATS, step, WIFI_GRACE_MS, wakeAt, type Event, type Request, type State, type Wifi } from "../src/machine.ts";
import { EMPTY } from "../src/storage.ts";

const TOKEN = "c".repeat(43);
const OLD = "d".repeat(43);
const SUMMARY = demoSummary(dayNumber("2026-11-28")!);
const CODE: Reply = { type: "pair_code", code: "K7F29Q", token: TOKEN, expiresInMs: 600_000, pollMs: 5000 };

/** A little bar: the machine, a clock, and what it asked for. */
class Bar {
  state: State;
  now = 1_000_000;
  sent: Request[] = [];
  saved: unknown[] = [];

  constructor(stored = EMPTY) {
    this.state = boot(stored, this.now);
    this.tick();
  }

  private apply(result: ReturnType<typeof step>) {
    this.state = result.state;
    if (result.send !== null) this.sent.push(result.send);
    if (result.save !== null) this.saved.push(result.save);
  }

  tick() {
    this.apply(step(this.state, { type: "tick" }, this.now));
  }

  /** Lets time pass up to the machine's next wake-up, and ticks. */
  wait(ms?: number) {
    this.now = ms === undefined ? Math.max(this.now, wakeAt(this.state)) : this.now + ms;
    this.tick();
  }

  wifi(wifi: Wifi) {
    assert.equal(this.state.pending, "wifi");
    const result = step(this.state, { type: "wifi", wifi }, this.now);
    this.state = result.state;
    if (result.send !== null) this.sent.push(result.send);
  }

  press(event: "refresh" | "wheel") {
    const result = step(this.state, event === "refresh" ? { type: "refresh" } : { type: "wheel", step: 1 }, this.now);
    this.state = result.state;
    if (result.send !== null) this.sent.push(result.send);
  }

  reply(reply: Reply) {
    const call = this.state.pending;
    assert.ok(call !== null && call !== "wifi", "no request to the backend on its way");
    this.apply(step(this.state, { type: "reply", call, reply }, this.now));
  }

  /** The last request asked for, then forgotten. */
  take(): Request | undefined {
    return this.sent.pop();
  }
}

test("a full pairing: code, pending, linked, hello, then the stats", () => {
  const bar = new Bar();
  assert.equal(bar.state.view, "pairing");
  assert.equal(bar.take(), "pair");

  bar.reply(CODE);
  assert.equal(bar.state.pairing!.code, "K7F29Q");
  assert.equal(bar.take(), undefined);

  bar.wait();
  assert.equal(bar.take(), "status");
  bar.reply({ type: "pending" });
  bar.wait(4999);
  assert.equal(bar.take(), undefined, "polled before the interval");
  bar.wait(1);
  assert.equal(bar.take(), "status");

  bar.reply({ type: "linked", firstname: "Thomas" });
  assert.equal(bar.state.view, "hello");
  assert.equal(bar.state.token, TOKEN);
  assert.deepEqual(bar.saved[bar.saved.length - 1], { device_token: TOKEN, last_activity_id: null, last_summary: null });
  // The summary is asked for during the hello.
  assert.equal(bar.take(), "summary");
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.view, "hello", "the hello stays its 2 s");

  bar.wait();
  assert.equal(bar.state.view, "stats");
  assert.equal(bar.now - bar.state.shownAt, 0);
  assert.deepEqual(bar.saved[bar.saved.length - 1], { device_token: TOKEN, last_activity_id: SUMMARY.last!.id, last_summary: SUMMARY });
});

test("a hello that ends before the summary is in shows loading", () => {
  const bar = new Bar();
  bar.reply(CODE);
  bar.wait();
  bar.reply({ type: "linked", firstname: "" });
  bar.wait(HELLO_MS);
  assert.equal(bar.state.view, "loading");
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.view, "stats");
});

test("an expired code, from the backend or the clock, gets a new one", () => {
  const bar = new Bar();
  bar.reply(CODE);
  bar.wait();
  bar.take();
  bar.reply({ type: "expired" });
  assert.equal(bar.take(), "pair");
  assert.equal(bar.state.pairing, null);

  bar.reply({ ...CODE, expiresInMs: 7000 });
  const since = bar.now;
  bar.wait();
  assert.equal(bar.now - bar.state.pairing!.since, 5000);
  bar.reply({ type: "pending" });
  bar.wait();
  assert.equal(bar.now - since, 7000);
  // Seven seconds after the code came: gone, and a new one asked for.
  assert.equal(bar.state.pairing, null);
  assert.equal(bar.take(), "pair");
});

test("a pairing that cannot reach the backend backs off: 5 s, 10 s, 20 s... 60 s", () => {
  const bar = new Bar();
  const waits: number[] = [];
  for (let i = 0; i < 6; i++) {
    bar.reply({ type: "failed", reason: "offline" });
    const before = bar.now;
    bar.wait();
    waits.push(bar.now - before);
  }
  assert.deepEqual(waits, [5000, 10_000, 20_000, 40_000, 60_000, 60_000]);
  bar.reply(CODE);
  assert.equal(bar.state.failures, 0);
  assert.equal(backoff(3, 15_000, 300_000), 60_000);
});

test("a stored token shows the stored stats at once and refreshes them every 10 minutes", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: "9", last_summary: SUMMARY });
  assert.equal(bar.state.view, "stats");
  assert.equal(bar.take(), "summary");
  bar.reply({ type: "summary", summary: { ...SUMMARY, ytd: { km: 1300, count: 150 } } });
  bar.wait();
  assert.equal(bar.now - 1_000_000, REFRESH_MS);
  assert.equal(bar.take(), "summary");
});

test("a stored token without stats shows loading until they come", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: null });
  assert.equal(bar.state.view, "loading");
  bar.reply({ type: "failed", reason: "HTTP 503" });
  assert.equal(bar.state.view, "loading");
  bar.wait();
  assert.equal(bar.now - 1_000_000, 15_000);
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.view, "stats");
});

test("a 503 keeps the stats on screen", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  bar.reply({ type: "failed", reason: "HTTP 503" });
  assert.equal(bar.state.view, "stats");
  assert.deepEqual(bar.state.summary, SUMMARY);
});

for (const reply of [{ type: "unauthorized" }, { type: "not_linked" }] as const) {
  test(`a ${reply.type} summary forgets the account and pairs again`, () => {
    const bar = new Bar({ device_token: OLD, last_activity_id: "9", last_summary: SUMMARY });
    bar.take();
    bar.reply(reply);
    assert.equal(bar.state.view, "pairing");
    assert.equal(bar.state.token, null);
    assert.equal(bar.state.summary, null);
    assert.deepEqual(bar.saved[bar.saved.length - 1], EMPTY);
    assert.equal(bar.take(), "pair");
  });
}

test("a status for an unknown code gets a new one", () => {
  const bar = new Bar();
  bar.reply(CODE);
  bar.wait();
  bar.reply({ type: "unauthorized" });
  assert.equal(bar.state.pairing, null);
  assert.equal(bar.take(), "pair");
});

test("one request at a time, and a reply to another one is dropped", () => {
  const bar = new Bar();
  assert.equal(bar.state.pending, "pair");
  bar.wait(60_000);
  assert.deepEqual(bar.sent, ["pair"]);
  const before = bar.state;
  const result = step(bar.state, { type: "reply", call: "summary", reply: { type: "summary", summary: SUMMARY } }, bar.now);
  assert.equal(result.state, before);
});

test("the wheel turns the stats screens, in a loop, and nothing else", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  const turn = (step_: 1 | -1) => {
    bar.state = step(bar.state, { type: "wheel", step: step_ }, bar.now).state;
    return bar.state.index;
  };
  assert.deepEqual([turn(1), turn(1), turn(1), turn(-1)], [1, 2, 3, 2]);

  const pairing = new Bar();
  assert.equal(step(pairing.state, { type: "wheel", step: 1 }, pairing.now).state.index, 0);
});

test("without a Runna plan, the wheel and the rotation go past the plan's screen: every turn shows another screen", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: { ...SUMMARY, plan: undefined } });
  const screens: string[] = [];
  const turn = (event: Event) => {
    bar.state = step(bar.state, event, bar.now).state;
    screens.push(STATS[((bar.state.index % STATS.length) + STATS.length) % STATS.length]!);
  };
  for (let i = 0; i < 6; i++) turn({ type: "wheel", step: 1 });
  assert.deepEqual(screens, ["weeks", "month", "year", "streak", "last", "week"]);
  screens.length = 0;
  turn({ type: "wheel", step: -1 });
  turn({ type: "wheel", step: -1 });
  assert.deepEqual(screens, ["last", "streak"]);

  const rotating = new Bar({ device_token: OLD, last_activity_id: null, last_summary: { ...SUMMARY, plan: undefined } });
  rotating.state = { ...rotating.state, rotate: true, index: 0 };
  rotating.state = step(rotating.state, { type: "rotate" }, rotating.now).state;
  assert.equal(STATS[rotating.state.index % STATS.length], "weeks", "no second turn on the 12 weeks");

  // With a plan, its screen comes right after the week.
  const planned = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  planned.state = step(planned.state, { type: "wheel", step: 1 }, planned.now).state;
  assert.equal(STATS[planned.state.index], "next");
  planned.state = step(planned.state, { type: "wheel", step: 1 }, planned.now).state;
  assert.equal(STATS[planned.state.index], "race");
});

const NETWORK: Reply = { type: "failed", reason: "offline", network: true };

test("an unanswered request checks the Wi-Fi: down, the bar waits for it, checking every 5 s", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  bar.reply(NETWORK);
  assert.equal(bar.take(), "wifi", "checked at once");
  bar.wifi("down");
  assert.equal(bar.state.offline, true);
  bar.wait();
  assert.equal(bar.now - 1_000_000, 5000);
  assert.equal(bar.take(), "wifi");
  bar.wifi("down");
  bar.press("wheel");
  assert.equal(bar.state.index, 0, "the wheel does nothing offline");
  // OK checks again now.
  bar.press("refresh");
  assert.equal(bar.take(), "wifi");
  bar.wifi("up");
  assert.equal(bar.state.offline, false);
  assert.equal(bar.take(), "summary", "tried again at once");
});

test("at power on the Wi-Fi is still connecting: the stats stay, no NO WI-FI, the summary as soon as it is up", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  assert.equal(bar.take(), "summary");
  bar.reply(NETWORK);
  assert.equal(bar.take(), "wifi");
  bar.wifi("connecting");
  assert.equal(bar.state.offline, false, "connecting is not offline yet");
  assert.equal(bar.state.view, "stats");
  bar.wait();
  assert.equal(bar.now - 1_000_000, 2000, "checked again soon");
  assert.equal(bar.take(), "wifi", "the Wi-Fi first, not the backend");
  bar.wifi("connecting");
  bar.press("refresh");
  assert.equal(bar.take(), "wifi", "OK while connecting checks the Wi-Fi");
  bar.wifi("up");
  assert.equal(bar.state.offline, false);
  assert.equal(bar.state.wifiAt, null);
  assert.equal(bar.take(), "summary", "tried again at once, without the backoff");
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.failures, 0);
});

test("a Wi-Fi connecting for too long says NO WI-FI", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  bar.take();
  bar.reply(NETWORK);
  const lost = bar.now;
  bar.wifi("connecting");
  while (bar.now - lost < WIFI_GRACE_MS) {
    assert.equal(bar.state.offline, false);
    bar.wait();
    assert.equal(bar.take(), "wifi", "never the backend while connecting");
    bar.wifi("connecting");
  }
  assert.equal(bar.state.offline, true);
  bar.wait();
  bar.wifi("up");
  assert.equal(bar.state.offline, false);
  assert.equal(bar.take(), "summary");
});

test("a 503 does not check the Wi-Fi; an unanswered request with the Wi-Fi up keeps its backoff", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  bar.reply({ type: "failed", reason: "HTTP 503" });
  assert.equal(bar.state.wifiAt, null);
  bar.wait();
  bar.take();
  bar.reply(NETWORK);
  bar.wifi("up");
  assert.equal(bar.state.dueAt - bar.now, 30_000);
  bar.wait();
  assert.equal(bar.take(), "summary");
  bar.reply(NETWORK);
  bar.wifi(null);
  assert.equal(bar.state.offline, false);
});

test("OK fetches the summary now, and not twice at once", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  bar.take();
  bar.press("refresh");
  assert.equal(bar.take(), undefined, "one already on its way");
  bar.reply({ type: "summary", summary: SUMMARY });
  bar.wait(1000);
  bar.press("refresh");
  assert.equal(bar.take(), "summary");
  assert.equal(new Bar().state.view, "pairing");
  const pairing = new Bar();
  pairing.take();
  pairing.reply(CODE);
  pairing.press("refresh");
  assert.equal(pairing.take(), undefined, "nothing to refresh while pairing");
});

test("a new activity shows the last activity; the first summary does not", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.index, 0, "no jump to the last activity");
  assert.equal(bar.state.lastActivityId, SUMMARY.last!.id);

  bar.wait();
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.index, 0, "no jump to the last activity");

  const newer = { ...SUMMARY, last: { ...SUMMARY.last!, id: "777" } };
  bar.wait();
  bar.reply({ type: "summary", summary: newer });
  assert.equal(bar.state.index, STATS.indexOf("last"), "the last activity's screen");
  assert.equal(bar.state.index, STATS.indexOf("last"), "the last activity's screen");
  assert.equal(bar.state.shownAt, bar.now);
  assert.equal((bar.saved[bar.saved.length - 1] as { last_activity_id: string }).last_activity_id, "777");

  // A summary with no activity at all (every one deleted) keeps the id the bar knows.
  bar.wait();
  bar.reply({ type: "summary", summary: { ...SUMMARY, last: null } });
  assert.equal(bar.state.lastActivityId, "777");
});

test("a stored last activity is compared with the first summary after launch", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: "old", last_summary: SUMMARY });
  bar.reply({ type: "summary", summary: { ...SUMMARY, last: { ...SUMMARY.last!, pr_count: 0 } } });
  assert.equal(bar.state.index, STATS.indexOf("last"), "the last activity's screen");
});

test("pairing again forgets the last activity: no chime for the new account's first summary", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: "old", last_summary: SUMMARY });
  bar.reply({ type: "unauthorized" });
  bar.reply(CODE);
  bar.wait();
  bar.reply({ type: "linked", firstname: "Sam" });
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.index, 0, "no jump to the last activity");
});

test("unlinking: OK held asks, the big button confirms, DELETE, then a new pairing with nothing kept", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: SUMMARY.last!.id, last_summary: SUMMARY });
  bar.reply({ type: "summary", summary: SUMMARY });
  const press = (event: "unlink" | "start" | "refresh") => {
    const result = step(bar.state, { type: event }, bar.now);
    bar.state = result.state;
    if (result.send !== null) bar.sent.push(result.send);
    if (result.save !== null) bar.saved.push(result.save);
  };

  press("unlink");
  assert.equal(bar.state.view, "confirm");
  press("refresh");
  assert.equal(bar.state.view, "stats", "OK cancels");
  press("unlink");
  bar.press("wheel");
  assert.equal(bar.state.view, "stats", "the wheel cancels");
  assert.equal(bar.state.index, 0, "and does not turn the screens");

  press("unlink");
  press("start");
  assert.equal(bar.state.view, "unlinking");
  assert.equal(bar.take(), "unlink");
  bar.reply({ type: "failed", reason: "HTTP 500" });
  assert.equal(bar.state.view, "confirm");
  assert.equal(bar.state.unlinkFailed, true);
  assert.equal(bar.state.token, OLD, "still linked");

  press("start");
  assert.equal(bar.take(), "unlink");
  bar.reply({ type: "unlinked" });
  assert.equal(bar.state.view, "pairing");
  assert.deepEqual(bar.saved[bar.saved.length - 1], EMPTY);
  assert.equal(bar.take(), "pair");
});

test("unlinking waits for a request already on its way", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  assert.equal(bar.state.pending, "summary");
  bar.state = step(bar.state, { type: "unlink" }, bar.now).state;
  bar.state = step(bar.state, { type: "start" }, bar.now).state;
  assert.equal(bar.state.pending, "summary");
  bar.reply({ type: "summary", summary: SUMMARY });
  assert.equal(bar.state.view, "unlinking", "the summary does not bring the stats back");
  assert.equal(bar.take(), "unlink");
});

test("no unlinking before the bar is linked", () => {
  const bar = new Bar();
  assert.equal(step(bar.state, { type: "unlink" }, bar.now).state.view, "pairing");
});

test("the big button turns rotation on and off; rotating moves on one screen", () => {
  const bar = new Bar({ device_token: OLD, last_activity_id: null, last_summary: SUMMARY });
  assert.equal(bar.state.rotate, false);
  assert.equal(step(bar.state, { type: "rotate" }, bar.now).state.index, 0, "not rotating");
  bar.state = step(bar.state, { type: "start" }, bar.now).state;
  assert.equal(bar.state.rotate, true);
  bar.now += 8000;
  bar.state = step(bar.state, { type: "rotate" }, bar.now).state;
  assert.equal(bar.state.index, 1);
  assert.equal(bar.state.shownAt, bar.now);
  bar.state = step(bar.state, { type: "start" }, bar.now).state;
  assert.equal(bar.state.rotate, false);
  assert.equal(boot(EMPTY, 0, true).rotate, true);
});
