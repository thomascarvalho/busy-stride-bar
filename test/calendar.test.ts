import assert from "node:assert/strict";
import { test } from "node:test";
import { dateOf, dayNumber, localDay, offsetOf, weekday, yearProgress } from "../src/calendar.ts";

test("dates are read strictly", () => {
  assert.equal(dayNumber("1970-01-01"), 0);
  assert.equal(dateOf(dayNumber("2026-11-28")!), "2026-11-28");
  assert.equal(dayNumber("2026-02-29"), null);
  assert.equal(dayNumber("2028-02-29"), dayNumber("2028-03-01")! - 1);
  assert.equal(dayNumber("2026-13-01"), null);
  assert.equal(dayNumber("2026-1-01"), null);
  assert.equal(dayNumber(""), null);
  assert.equal(dayNumber("2026-11-28T00:00:00Z"), null);
});

test("weekdays count from Monday", () => {
  assert.equal(weekday(dayNumber("2026-11-30")!), 0);
  assert.equal(weekday(dayNumber("2026-11-28")!), 5);
  assert.equal(weekday(dayNumber("2026-11-29")!), 6);
  assert.equal(weekday(dayNumber("1969-12-29")!), 0);
});

test("today is the local day, not the UTC one", () => {
  const lateEvening = Date.UTC(2026, 10, 28, 23, 30);
  assert.equal(dateOf(localDay(lateEvening, 0)), "2026-11-28");
  assert.equal(dateOf(localDay(lateEvening, 60)), "2026-11-29");
  assert.equal(dateOf(localDay(Date.UTC(2026, 10, 28, 2), -300)), "2026-11-27");
});

test("how far into its year a day is", () => {
  assert.deepEqual(yearProgress(dayNumber("2026-01-01")!), { elapsed: 0, length: 365 });
  assert.deepEqual(yearProgress(dayNumber("2026-12-31")!), { elapsed: 364, length: 365 });
  assert.deepEqual(yearProgress(dayNumber("2028-12-31")!), { elapsed: 365, length: 366 });
});

test("the bar's UTC offset is read off its timestamp", () => {
  assert.equal(offsetOf("2026-11-28T10:00:00+01:00"), 60);
  assert.equal(offsetOf("2026-07-01T10:00:00+0200"), 120);
  assert.equal(offsetOf("2026-11-28T10:00:00-05:30"), -330);
  assert.equal(offsetOf("2026-11-28T10:00:00Z"), 0);
  assert.equal(offsetOf("2026-11-28T10:00:00"), null);
  assert.equal(offsetOf("2026-11-28"), null);
});
