import assert from "node:assert/strict";
import { test } from "node:test";
import { dayNumber } from "../src/calendar.ts";
import { demoSummary } from "../src/demo.ts";
import { EMPTY, readStored, StoredValue } from "../src/storage.ts";

const TOKEN = "b".repeat(43);
const SUMMARY = demoSummary(dayNumber("2026-11-28")!);

class FakeStore {
  items = new Map<string, string>();
  writes = 0;
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.writes++;
    this.items.set(key, value);
  }
}

test("what is stored is read field by field", () => {
  assert.deepEqual(readStored(null), EMPTY);
  assert.deepEqual(readStored("{broken"), EMPTY);
  const full = { device_token: TOKEN, last_activity_id: "1", last_summary: SUMMARY };
  assert.deepEqual(readStored(JSON.stringify(full)), full);
  assert.deepEqual(readStored(JSON.stringify({ ...full, device_token: "short" })), { device_token: null, last_activity_id: "1", last_summary: null });
  assert.deepEqual(readStored(JSON.stringify({ ...full, last_summary: { v: 9 } })).last_summary, null);
});

test("a save writes to flash only when the value changed", () => {
  const store = new FakeStore();
  const value = new StoredValue(store);
  assert.deepEqual(value.load(), EMPTY);
  const full = { device_token: TOKEN, last_activity_id: null, last_summary: SUMMARY };
  value.save(full);
  value.save({ ...full });
  assert.equal(store.writes, 1);
  assert.deepEqual(new StoredValue(store).load(), full);
});
