import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayElement, RectangleElement, TextElement } from "../shared/device.ts";
import { dateOf, dayNumber } from "../src/calendar.ts";
import { measured } from "../src/fonts.ts";
import { demoSummary } from "../src/demo.ts";
import { hasData } from "../src/screens/app.ts";
import { COLORS, crowds, inside } from "../src/screens/common.ts";
import { planFrame, planPages, type StatsView } from "../src/screens/stats.ts";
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

test("the plan's screen shows only when there is a workout or a race ahead", () => {
  assert.equal(hasData("plan", withPlan(undefined)), false);
  assert.equal(hasData("plan", withPlan({ next: null, race: null, week: null, progress: { done: 59, total: 59 } })), false);
  assert.equal(hasData("plan", withPlan(PLAN)), true);
  assert.deepEqual(planPages(PLAN), ["next", "race"]);
  assert.deepEqual(planPages({ ...PLAN, race: null }), ["next"]);
  assert.deepEqual(planPages({ ...PLAN, next: null }), ["race"]);
});

test("the next workout: its distance big, the day, the kind of run, the plan's progress along the bottom", () => {
  const elements = planFrame(view(PLAN), 0);
  assert.equal(textOf(elements, "big"), "7");
  assert.equal(textOf(elements, "unit"), "km");
  assert.equal(textOf(elements, "label"), "THU");
  assert.equal(textOf(elements, "context"), "EASY");
  assert.equal((elements.find((el) => el.id === "big") as TextElement).color, COLORS.plan);
  const filled = elements.find((el) => el.id === "gauge") as RectangleElement;
  assert.equal(filled.width, Math.round((72 * 14) / 59));
  assert.equal(textOf(elements, "b_title"), "NEXT");
  assert.equal(textOf(elements, "b_value"), "Easy run, 7 km");
  assert.equal(textOf(elements, "b_detail"), "Thu 17 Dec, week 13 of 24");

  const on = (date: string) => textOf(planFrame(view({ ...PLAN, next: { ...PLAN.next!, date } }), 0), "label");
  assert.equal(on(dateOf(TODAY)), "TODAY");
  assert.equal(on(dateOf(TODAY - 1)), "TODAY", "a workout still ahead from yesterday's summary is today's");
  assert.equal(on(dateOf(TODAY + 1)), "TMRW");
  assert.equal(on(dateOf(TODAY + 10)), "25 DEC");
});

test("a strength day shows its duration, the race its countdown", () => {
  const strength = planFrame(view({ ...PLAN, next: { date: "2026-12-18", week: 13, type: "LEGS_AND_CORE", km: null, duration_s: 1800 } }), 0);
  assert.deepEqual([textOf(strength, "big"), textOf(strength, "unit"), textOf(strength, "context")], ["30", "min", "STRENGTH"]);
  assert.equal(textOf(strength, "b_value"), "Strength, 30 min");

  const race = planFrame(view(PLAN), 1);
  assert.deepEqual([textOf(race, "big"), textOf(race, "unit"), textOf(race, "label"), textOf(race, "context")], ["82", "days", "RACE", "21.1 KM"]);
  assert.equal(textOf(race, "b_title"), "RACE");
  assert.equal(textOf(race, "b_value"), "In 82 days");
  assert.equal(textOf(race, "b_detail"), "Sun 7 Mar, 21.1 km, 14 of 59 workouts done");

  const raceDay = planFrame(view({ ...PLAN, next: null, race: { date: dateOf(TODAY), km: 42.2, days: 0 } }), 0);
  assert.deepEqual([textOf(raceDay, "big"), textOf(raceDay, "unit"), textOf(raceDay, "label"), textOf(raceDay, "context")], ["42.2", "km", "RACE", "TODAY"]);
  assert.equal(textOf(raceDay, "b_value"), "Today");
  assert.equal(textOf(planFrame(view({ ...PLAN, race: { date: dateOf(TODAY + 1), km: 21.1, days: 1 } }), 1), "unit"), "day");
  // A summary from two days ago: counted from the race's date, not the days it said then.
  assert.equal(textOf(planFrame(view({ ...PLAN, race: { ...PLAN.race!, days: 84 } }), 1), "big"), "82");

  // A kind named after an object's method is spelled like any unknown one.
  const odd = planFrame(view({ ...PLAN, next: { ...PLAN.next!, type: "toString" } }), 0);
  assert.equal(textOf(odd, "context"), "TOSTRING");
});

test("every kind of workout, distance, duration and day fits the front", () => {
  const types = ["EASY_RUN", "LONG_RUN", "INTERVALS", "TEMPO", "TIME_TRIAL", "TAPER_INTERVALS", "LEGS_AND_CORE", "RACE", "HILL_REPEATS", "SOME_VERY_LONG_UNKNOWN_KIND", "X"];
  const kms = [null, 0.4, 5, 7, 12.5, 21.1, 42.2, 99.9, 160.9];
  const durations = [null, 0, 600, 2700, 6900, 36_000];
  const days = [0, 1, 2, 6, 10, 200];
  for (const type of types) {
    for (const km of kms) {
      for (const duration_s of durations) {
        for (const ahead of days) {
          const plan: Plan = { ...PLAN, next: { date: dateOf(TODAY + ahead), week: 9, type, km, duration_s }, race: { date: dateOf(TODAY + ahead * 10), km, days: ahead * 10 } };
          planPages(plan).forEach((_, page) => assertFits(planFrame(view(plan), page), `${type} ${km} ${duration_s} +${ahead}d page ${page}`));
        }
      }
    }
  }
});
