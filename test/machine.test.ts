import assert from "node:assert/strict";
import { test } from "node:test";
import type { Call, Reply } from "../src/api.ts";
import { dayNumber } from "../src/calendar.ts";
import { demoSummary } from "../src/demo.ts";
import { backoff, boot, HELLO_MS, REFRESH_MS, step, wakeAt, type State } from "../src/machine.ts";
import { EMPTY } from "../src/storage.ts";

const TOKEN = "c".repeat(43);
const OLD = "d".repeat(43);
const SUMMARY = demoSummary(dayNumber("2026-11-28")!);
const CODE: Reply = { type: "pair_code", code: "K7F29Q", token: TOKEN, expiresInMs: 600_000, pollMs: 5000 };

/** A little bar: the machine, a clock, and what it asked for. */
class Bar {
  state: State;
  now = 1_000_000;
  sent: Call[] = [];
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

  reply(reply: Reply) {
    const call = this.state.pending;
    assert.ok(call !== null, "no request on its way");
    this.apply(step(this.state, { type: "reply", call, reply }, this.now));
  }

  /** The last request asked for, then forgotten. */
  take(): Call | undefined {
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
  assert.deepEqual(bar.saved[bar.saved.length - 1], { device_token: TOKEN, last_activity_id: null, last_summary: SUMMARY });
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
  assert.deepEqual([turn(1), turn(1), turn(1), turn(-1)], [1, 2, 0, 2]);

  const pairing = new Bar();
  assert.equal(step(pairing.state, { type: "wheel", step: 1 }, pairing.now).state.index, 0);
});
