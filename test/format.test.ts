import assert from "node:assert/strict";
import { test } from "node:test";
import { dayNumber } from "../src/calendar.ts";
import { formatElevation, formatHours, formatKm, formatMoving, formatPace, formatSpeed, relativeDay } from "../src/format.ts";

test("distances: one decimal under 100 km, whole kilometres under 10,000, then thousands", () => {
  assert.equal(formatKm(0), "0");
  assert.equal(formatKm(0.04), "0");
  assert.equal(formatKm(0.05), "0.1");
  assert.equal(formatKm(23.44), "23.4");
  assert.equal(formatKm(5), "5.0");
  assert.equal(formatKm(99.94), "99.9");
  // Rounds to 100.0, which is too long: whole kilometres from there.
  assert.equal(formatKm(99.96), "100");
  assert.equal(formatKm(1234.5), "1235");
  assert.equal(formatKm(9999.4), "9999");
  assert.equal(formatKm(9999.6), "10.0K");
  assert.equal(formatKm(12_345), "12.3K");
  assert.equal(formatKm(99_949), "99.9K");
  assert.equal(formatKm(123_456), "123K");
  assert.equal(formatKm(-3), "0");
});

test("paces: minutes and seconds per kilometre, past 10 minutes too", () => {
  assert.equal(formatPace(306), "5:06");
  assert.equal(formatPace(305.6), "5:06");
  assert.equal(formatPace(59.6), "1:00");
  assert.equal(formatPace(760), "12:40");
  assert.equal(formatPace(3599), "59:59");
  assert.equal(formatPace(null), null);
  assert.equal(formatPace(0), null);
});

test("speeds: km/h with one decimal, from the distance and the moving time", () => {
  assert.equal(formatSpeed(64.3, 8160), "28.4");
  assert.equal(formatSpeed(30, 3600), "30.0");
  assert.equal(formatSpeed(10, 0), null);
  assert.equal(formatSpeed(0, 600), null);
});

test("climbing and moving time", () => {
  assert.equal(formatElevation(85.4), "+85");
  assert.equal(formatElevation(0), "+0");
  assert.equal(formatMoving(3120), "52 min");
  assert.equal(formatMoving(8040), "2h14");
  assert.equal(formatMoving(3599), "1h00");
});

test("when an activity was: today, yesterday, a weekday within a week, else a date", () => {
  const today = dayNumber("2026-11-28")!; // a Saturday
  assert.deepEqual(relativeDay(today, today), ["TODAY"]);
  assert.deepEqual(relativeDay(today + 1, today), ["TODAY"]);
  assert.deepEqual(relativeDay(today - 1, today), ["YESTERDAY", "FRI"]);
  assert.deepEqual(relativeDay(today - 5, today), ["MON"]);
  assert.deepEqual(relativeDay(today - 6, today), ["SUN"]);
  assert.deepEqual(relativeDay(today - 7, today), ["21 NOV"]);
  assert.deepEqual(relativeDay(dayNumber("2026-01-02")!, today), ["2 JAN"]);
});

test("long moving times: minutes, hours with a decimal under 10, whole hours", () => {
  assert.deepEqual(formatHours(45 * 60), { value: "45", unit: "min" });
  assert.deepEqual(formatHours(7.75 * 3600), { value: "7.8", unit: "h" });
  assert.deepEqual(formatHours(412_800), { value: "115", unit: "h" });
});
