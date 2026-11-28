import assert from "node:assert/strict";
import { test } from "node:test";
import { call, readPair, readStatus, readSummaryReply, type Fetch } from "../src/api.ts";
import { dayNumber } from "../src/calendar.ts";
import { demoBackend, demoSummary } from "../src/demo.ts";
import { readSummary } from "../src/summary.ts";

const TOKEN = "a".repeat(43);

test("POST /pair: the code and the token, checked; the poll interval kept between 2 and 60 s", () => {
  assert.deepEqual(readPair(200, { pair_code: "K7F29Q", device_token: TOKEN, expires_in: 600, poll_interval: 5 }), {
    type: "pair_code",
    code: "K7F29Q",
    token: TOKEN,
    expiresInMs: 600_000,
    pollMs: 5000,
  });
  assert.equal((readPair(200, { pair_code: "K7F29Q", device_token: TOKEN, poll_interval: 0 }) as { pollMs: number }).pollMs, 2000);
  assert.equal((readPair(200, { pair_code: "K7F29Q", device_token: TOKEN, poll_interval: 600 }) as { pollMs: number }).pollMs, 60_000);
  // I, L, O, 0 and 1 are not in the alphabet.
  assert.equal(readPair(200, { pair_code: "K7F2IO", device_token: TOKEN }).type, "failed");
  assert.equal(readPair(200, { pair_code: "K7F29Q", device_token: "short" }).type, "failed");
  assert.deepEqual(readPair(429, { error: "rate_limited" }), { type: "failed", reason: "rate limited" });
  assert.equal(readPair(500, null).type, "failed");
});

test("GET /pair/status", () => {
  assert.deepEqual(readStatus(200, { status: "pending" }), { type: "pending" });
  assert.deepEqual(readStatus(200, { status: "linked", firstname: "Thomas" }), { type: "linked", firstname: "Thomas" });
  assert.deepEqual(readStatus(200, { status: "linked" }), { type: "linked", firstname: "" });
  assert.deepEqual(readStatus(200, { status: "expired" }), { type: "expired" });
  assert.deepEqual(readStatus(401, { error: "unauthorized" }), { type: "unauthorized" });
  assert.equal(readStatus(200, { status: "weird" }).type, "failed");
});

test("GET /bar/summary: 401, 409 and 503 as the contract says", () => {
  const summary = demoSummary(dayNumber("2026-11-28")!);
  assert.deepEqual(readSummaryReply(200, summary), { type: "summary", summary });
  assert.deepEqual(readSummaryReply(401, null), { type: "unauthorized" });
  assert.deepEqual(readSummaryReply(409, { error: "not_linked" }), { type: "not_linked" });
  assert.equal(readSummaryReply(503, { error: "strava_unavailable" }).type, "failed");
  assert.equal(readSummaryReply(200, { v: 2 }).type, "failed");
});

test("a summary keeps only the fields the app uses, and refuses a broken one", () => {
  const raw = { ...demoSummary(dayNumber("2026-11-28")!), extra: "x".repeat(1000) };
  const read = readSummary(raw)!;
  assert.equal("extra" in read, false);
  assert.deepEqual(readSummary({ ...raw, last: null })!.last, null);
  assert.equal(readSummary({ ...raw, last: { ...raw.last, pace_s_per_km: null } })!.last!.pace_s_per_km, null);
  assert.equal(readSummary({ ...raw, week: { km: "23" } }), null);
  assert.equal(readSummary({ ...raw, last: { ...raw.last, id: 12 } }), null);
  assert.equal(readSummary("nope"), null);
});

test("call: the bearer token, the right route, and a reply for every outcome", async () => {
  const seen: string[] = [];
  const fetch: Fetch = (url, init) => {
    seen.push(`${init.method} ${url} ${init.headers.Authorization ?? "-"}`);
    if (url.endsWith("/pair")) return Promise.resolve({ status: 200, text: () => Promise.resolve("not json") });
    return Promise.reject(new Error("offline"));
  };
  assert.deepEqual(await call(fetch, "https://x.test", "pair", null), { type: "failed", reason: "bad pair reply" });
  assert.deepEqual(await call(fetch, "https://x.test", "summary", TOKEN), { type: "failed", reason: "offline", network: true });
  assert.deepEqual(seen, ["POST https://x.test/pair -", `GET https://x.test/bar/summary?sport=run Bearer ${TOKEN}`]);
});

test("the demo backend keeps the contract: pending, then linked after 10 s", async () => {
  let now = 0;
  const backend = demoBackend(() => now, () => dayNumber("2026-11-28")!);
  const pair = await call(backend, "demo", "pair", null);
  assert.equal(pair.type, "pair_code");
  const token = (pair as { token: string }).token;
  assert.deepEqual(await call(backend, "demo", "status", token), { type: "pending" });
  now = 10_000;
  assert.deepEqual(await call(backend, "demo", "status", token), { type: "linked", firstname: "Alex" });
  assert.equal((await call(backend, "demo", "summary", token)).type, "summary");
  assert.deepEqual(await call(backend, "demo", "summary", TOKEN), { type: "unauthorized" });
});
