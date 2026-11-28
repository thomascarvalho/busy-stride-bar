import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { dayNumber } from "../src/calendar.ts";
import { BOUNDS, DEFAULTS, readSettings, SETTINGS_VERSION, SPORTS } from "../src/settings.ts";

const file = JSON.parse(readFileSync(new URL("../src/appmeta/settings.json", import.meta.url), "utf8"));
const fields = file.fields;

test("settings.ts follows appmeta/settings.json", () => {
  assert.equal(file.version, SETTINGS_VERSION);
  assert.deepEqual(Object.keys(fields), ["sport", "weekly_goal_km", "yearly_goal_km", "race_name", "race_date", "sound", "auto_rotate"]);
  assert.equal(fields.sport.default, DEFAULTS.sport);
  assert.deepEqual(
    fields.sport.options.map((o: { value: string }) => o.value),
    SPORTS,
  );
  assert.equal(fields.weekly_goal_km.default, DEFAULTS.weeklyGoalKm);
  assert.equal(fields.yearly_goal_km.default, DEFAULTS.yearlyGoalKm);
  for (const key of ["weekly_goal_km", "yearly_goal_km"] as const) {
    assert.deepEqual({ min: fields[key].min, max: fields[key].max }, BOUNDS[key]);
  }
  assert.equal(fields.race_name.default, DEFAULTS.raceName);
  assert.equal(fields.race_date.default, "");
  assert.equal(fields.sound.default, DEFAULTS.sound);
  assert.equal(fields.auto_rotate.default, DEFAULTS.autoRotate);
});

test("stored settings are read field by field, with the defaults for anything else", () => {
  assert.deepEqual(readSettings(undefined), DEFAULTS);
  const read = readSettings({
    sport: "ride",
    weekly_goal_km: 120,
    yearly_goal_km: 99_999,
    race_name: "  Paris Marathon ",
    race_date: "2027-04-11",
    sound: false,
    auto_rotate: true,
  });
  assert.deepEqual(read, {
    sport: "ride",
    weeklyGoalKm: 120,
    yearlyGoalKm: 50_000,
    raceName: "Paris Marathon",
    raceDay: dayNumber("2027-04-11"),
    sound: false,
    autoRotate: true,
  });
  assert.equal(readSettings({ sport: "swim" }).sport, "run");
  assert.equal(readSettings({ weekly_goal_km: 12.5 }).weeklyGoalKm, 0);
  assert.equal(readSettings({ weekly_goal_km: 40 }).weeklyGoalKm, 40);
  assert.equal(readSettings({ weekly_goal_km: -4 }).weeklyGoalKm, 0);
  for (const date of ["", "11/04/2027", "2027-02-30", "2027-4-11"]) assert.equal(readSettings({ race_date: date }).raceDay, null, date);
});
