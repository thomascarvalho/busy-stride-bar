import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayElement, RectangleElement, TextElement } from "../shared/device.ts";
import { dateOf, dayNumber } from "../src/calendar.ts";
import { measured } from "../src/fonts.ts";
import { demoSummary } from "../src/demo.ts";
import { hasData } from "../src/screens/app.ts";
import { COLORS, crowds, inside } from "../src/screens/common.ts";
import { nextFrame, raceFrame, type StatsView } from "../src/screens/stats.ts";
import { DEFAULT_GOALS, readSummary, type Plan, type Summary } from "../src/summary.ts";

const TODAY = dayNumber("2026-12-15")!;

const PLAN: Plan = {
  next: { date: "2026-12-17", week: 13, type: "EASY_RUN", km: 7, duration_s: 2700 },
  race: { date: "2027-03-07", km: 21.1, days: 82 },
  week: { index: 13, total: 24 },
  progress: { done: 14, total: 59 },
};

const base = demoSummary(TODAY);
const withPlan = (plan: Plan | undefined): Summary => ({ ...base, plan });
const view = (plan: Plan | undefined): StatsView => ({ summary: withPlan(plan), goals: DEFAULT_GOALS, today: TODAY });

const frontTexts = (elements: DisplayElement[]) => elements.filter((el): el is TextElement => el.display === "front" && el.type === "text");
const textOf = (elements: DisplayElement[], id: string) => (elements.find((el) => el.id === id) as TextElement | undefined)?.text;

function assertFits(elements: DisplayElement[], what: string): void {
  const texts = frontTexts(elements);
  for (const el of texts) {
    assert.ok(/^[\x20-\x7E]+$/.test(el.text), `${what}: "${el.text}" is not printable ASCII`);
    assert.ok(measured(el.font, el.text), `${what}: "${el.text}" has unmeasured characters`);
    assert.ok(inside(el), `${what}: "${el.text}" leaves the front`);
  }
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) assert.ok(!crowds(texts[i]!, texts[j]!), `${what}: "${texts[i]!.text}" and "${texts[j]!.text}" touch`);
  }
}

test("the summary keeps a well-formed plan and drops a broken one", () => {
  const raw = (plan: unknown) => JSON.parse(JSON.stringify({ ...base, plan }));
  assert.deepEqual(readSummary(raw(PLAN))?.plan, PLAN);
  // No Runna calendar: the backend sends null.
  assert.equal(readSummary(raw(null))?.plan, undefined);
  // A broken plan is left out, the rest of the summary kept.
  for (const broken of [{ ...PLAN, progress: undefined }, { ...PLAN, next: { ...PLAN.next, date: 7 } }, { ...PLAN, race: { date: "x", km: null, days: -1 } }, "plan"]) {
    const read = readSummary(raw(broken));
    assert.notEqual(read, null);
    assert.equal(read?.plan, undefined, JSON.stringify(broken));
  }
  // Optional parts may be null.
  const bare = { next: null, race: null, week: null, progress: { done: 3, total: 3 } };
  assert.deepEqual(readSummary(raw(bare))?.plan, bare);
  // A strength day has no distance; an unknown type is kept as it is.
  const strength = { ...PLAN, next: { date: "2026-12-18", week: 13, type: "LEGS_AND_CORE", km: null, duration_s: 1800 } };
  assert.deepEqual(readSummary(raw(strength))?.plan, strength);
});

test("the next workout and the race are two screens, each shown only when there is one", () => {
  assert.equal(hasData("next", withPlan(undefined)), false);
  assert.equal(hasData("race", withPlan(undefined)), false);
  assert.equal(hasData("next", withPlan(PLAN)), true);
  assert.equal(hasData("race", withPlan(PLAN)), true);
  assert.equal(hasData("next", withPlan({ ...PLAN, next: null })), false);
  assert.equal(hasData("race", withPlan({ ...PLAN, race: null })), false);
});

test("the next workout: NEXT, its distance big, the day and the kind of run, the plan's progress along the bottom", () => {
  const elements = nextFrame(view(PLAN));
  assert.equal(textOf(elements, "big"), "7");
  assert.equal(textOf(elements, "unit"), "km");
  assert.equal(textOf(elements, "label"), "NEXT");
  assert.equal(textOf(elements, "context"), "THU EASY");
  assert.equal((elements.find((el) => el.id === "big") as TextElement).color, COLORS.plan);
  const filled = elements.find((el) => el.id === "gauge") as RectangleElement;
  assert.equal(filled.width, Math.round((72 * 14) / 59));
  assert.equal(textOf(elements, "b_title"), "NEXT");
  assert.equal(textOf(elements, "b_value"), "Easy run, 7 km");
  assert.equal(textOf(elements, "b_detail"), "Thu 17 Dec, week 13 of 24");

  const on = (date: string) => textOf(nextFrame(view({ ...PLAN, next: { ...PLAN.next!, date } })), "context");
  assert.equal(on(dateOf(TODAY)), "TODAY EASY");
  assert.equal(on(dateOf(TODAY - 1)), "TODAY EASY", "a workout still ahead from yesterday's summary is today's");
  assert.equal(on(dateOf(TODAY + 1)), "TMRW EASY");
  assert.equal(on(dateOf(TODAY + 10)), "25 DEC EASY");
});

test("a strength day shows its duration, the race its countdown", () => {
  const strength = nextFrame(view({ ...PLAN, next: { date: "2026-12-18", week: 13, type: "LEGS_AND_CORE", km: null, duration_s: 1800 } }));
  assert.deepEqual([textOf(strength, "big"), textOf(strength, "unit"), textOf(strength, "label"), textOf(strength, "context")], ["30", "min", "NEXT", "FRI GYM"]);
  assert.equal(textOf(strength, "b_value"), "Strength, 30 min");

  const race = raceFrame(view(PLAN));
  assert.deepEqual([textOf(race, "big"), textOf(race, "unit"), textOf(race, "label"), textOf(race, "context")], ["82", "days", "RACE", "21.1 KM"]);
  assert.equal(textOf(race, "b_title"), "RACE");
  assert.equal(textOf(race, "b_value"), "In 82 days");
  assert.equal(textOf(race, "b_detail"), "Sun 7 Mar, 21.1 km, 14/59 done");

  const raceDay = raceFrame(view({ ...PLAN, next: null, race: { date: dateOf(TODAY), km: 42.2, days: 0 } }));
  assert.deepEqual([textOf(raceDay, "big"), textOf(raceDay, "unit"), textOf(raceDay, "label"), textOf(raceDay, "context")], ["42.2", "km", "RACE", "TODAY"]);
  assert.equal(textOf(raceDay, "b_value"), "Today");
  assert.equal(textOf(raceFrame(view({ ...PLAN, race: { date: dateOf(TODAY + 1), km: 21.1, days: 1 } })), "unit"), "day");
  // A summary from two days ago: counted from the race's date, not the days it said then.
  assert.equal(textOf(raceFrame(view({ ...PLAN, race: { ...PLAN.race!, days: 84 } })), "big"), "82");

  // A kind named after an object's method is spelled like any unknown one.
  const odd = nextFrame(view({ ...PLAN, next: { ...PLAN.next!, type: "toString" } }));
  assert.equal(textOf(odd, "context"), "THU TOSTRING");
});

test("every kind of workout, distance, duration and day fits the front, the day always shown", () => {
  const types = ["EASY_RUN", "LONG_RUN", "INTERVALS", "TEMPO", "TIME_TRIAL", "TAPER_INTERVALS", "LEGS_AND_CORE", "RACE", "HILL_REPEATS", "SOME_VERY_LONG_UNKNOWN_KIND", "X"];
  const kms = [null, 0.4, 5, 7, 12.5, 21.1, 42.2, 99.9, 160.9];
  const durations = [null, 0, 600, 2700, 6900, 36_000];
  const days = [0, 1, 2, 6, 10, 200];
  for (const type of types) {
    for (const km of kms) {
      for (const duration_s of durations) {
        for (const ahead of days) {
          const plan: Plan = { ...PLAN, next: { date: dateOf(TODAY + ahead), week: 9, type, km, duration_s }, race: { date: dateOf(TODAY + ahead * 10), km, days: ahead * 10 } };
          const what = `${type} ${km} ${duration_s} +${ahead}d`;
          const next = nextFrame(view(plan));
          assertFits(next, `next ${what}`);
          assert.equal(textOf(next, "label"), "NEXT", what);
          assert.ok(textOf(next, "context") !== undefined, `${what}: the day is shown`);
          const race = raceFrame(view(plan));
          assertFits(race, `race ${what}`);
          // The back's detail line in `small` stays clear of the system icons (x <= 144): about 38 characters.
          for (const frame of [next, race]) assert.ok((textOf(frame, "b_detail") ?? "").length <= 38, `${what}: "${textOf(frame, "b_detail")}" is too long for the back`);
        }
      }
    }
  }
});
