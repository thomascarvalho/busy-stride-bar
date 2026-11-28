import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayElement, TextElement } from "../shared/device.ts";
import { dateOf, dayNumber } from "../src/calendar.ts";
import { measured } from "../src/fonts.ts";
import { crowds, inside } from "../src/screens/common.ts";
import { pairingFrame, pairingPage } from "../src/screens/pairing.ts";
import { confirmFrame, displayName, helloFrame, unlinkingFrame, waitingFrame } from "../src/screens/messages.ts";
import { raceFrame, raceText } from "../src/screens/race.ts";
import { countLine, lastFrame, lastPages, weekFrame, yearFrame, yearPace, type StatsView } from "../src/screens/stats.ts";
import { DEFAULT_GOALS, type LastActivity, type Summary } from "../src/summary.ts";

const TODAY = dayNumber("2026-11-28")!;

const front = (elements: DisplayElement[]) => elements.filter((el) => el.display === "front");
const frontTexts = (elements: DisplayElement[]) => front(elements).filter((el): el is TextElement => el.type === "text");
const byId = (elements: DisplayElement[], id: string) => elements.find((el) => el.id === id);

/** No text leaves the front or comes within two columns of another; every one is measured and not empty. */
function assertLayout(elements: DisplayElement[], what: string): void {
  const ids = elements.map((el) => `${el.display}:${el.id}`);
  assert.equal(new Set(ids).size, ids.length, `${what}: an id is used twice`);

  const texts = frontTexts(elements);
  for (const el of texts) {
    assert.ok(el.text.length > 0, `${what}: empty text ${el.id}`);
    assert.ok(/^[\x20-\x7E]+$/.test(el.text), `${what}: "${el.text}" is not printable ASCII`);
    if (el.width === undefined) assert.ok(measured(el.font, el.text), `${what}: "${el.text}" has unmeasured characters in ${el.font}`);
    assert.ok(inside(el), `${what}: "${el.text}" leaves the front`);
  }
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      assert.ok(!crowds(texts[i]!, texts[j]!), `${what}: "${texts[i]!.text}" and "${texts[j]!.text}" touch`);
    }
  }
  for (const el of elements.filter((e) => e.display === "back" && e.type === "text")) {
    assert.ok((el as TextElement).text.length > 0, `${what}: empty text on the back`);
    assert.ok(el.x <= 144, `${what}: back element under the system icons`);
  }
}

const run: LastActivity = { id: "1", sport: "Run", km: 10.2, moving_s: 3120, pace_s_per_km: 306, elev_m: 85, date: dateOf(TODAY - 1) };

function summary(week: number, ytd: number, last: LastActivity | null): Summary {
  return { v: 1, updated_at: "2026-11-28T07:00:00Z", week: { km: week, count: 3, elev_m: 210, moving_s: 8040 }, ytd: { km: ytd, count: 142 }, last };
}

const DISTANCES = [0, 0.4, 9.9, 23.4, 99.96, 123.4, 1234.5, 9999.4, 12_345, 123_456];
const LASTS: (LastActivity | null)[] = [
  null,
  run,
  { ...run, km: 0, pace_s_per_km: null, elev_m: 0, date: dateOf(TODAY) },
  { ...run, km: 42.2, pace_s_per_km: 760, elev_m: 2345, date: dateOf(TODAY - 3) },
  { ...run, km: 168, pace_s_per_km: 3599, elev_m: 9876, date: dateOf(TODAY - 40) },
  { ...run, sport: "TrailRun", date: "not a date" },
  { ...run, sport: "Ride", km: 64.3, moving_s: 8160, elev_m: 820 },
  { ...run, sport: "GravelRide", km: 312.7, moving_s: 3600, elev_m: 4210 },
  { ...run, sport: "Swim", km: 1.5, pace_s_per_km: 1400, elev_m: 0 },
];
const GOALS = [DEFAULT_GOALS, { weeklyKm: 0, yearlyKm: 0 }, { weeklyKm: 1000, yearlyKm: 100_000 }, { weeklyKm: 5, yearlyKm: 100 }];

test("every stats screen fits the front, whatever the figures", () => {
  for (const km of DISTANCES) {
    for (const goals of GOALS) {
      for (const today of [TODAY, dayNumber("2026-01-01")!, dayNumber("2026-12-31")!]) {
        const view: StatsView = { summary: summary(km, km * 10, run), goals, today };
        assertLayout(weekFrame(view), `week ${km} km, goal ${goals.weeklyKm}`);
        assertLayout(yearFrame(view), `year ${km * 10} km, goal ${goals.yearlyKm}`);
      }
    }
  }
  for (const last of LASTS) {
    const view: StatsView = { summary: summary(23.4, 1234.5, last), goals: DEFAULT_GOALS, today: TODAY };
    lastPages(last).forEach((_, page) => assertLayout(lastFrame(view, page), `last ${last?.sport} ${last?.km} km, page ${page}`));
  }
});

test("the week's gauge fills towards the goal and turns green once it is reached", () => {
  const goals = DEFAULT_GOALS;
  const half = weekFrame({ summary: summary(15, 0, null), goals, today: TODAY });
  assert.equal((byId(half, "gauge") as { width: number }).width, 36);
  assert.equal((byId(half, "gauge") as { fill_colors: string[] }).fill_colors[0], "#FF9F1AFF");
  assert.equal((byId(half, "context") as TextElement).text, "OF 30");

  const done = weekFrame({ summary: summary(31.2, 0, null), goals, today: TODAY });
  assert.equal((byId(done, "gauge") as { width: number }).width, 72);
  assert.equal((byId(done, "gauge") as { fill_colors: string[] }).fill_colors[0], "#40FF70FF");

  assert.equal(byId(weekFrame({ summary: summary(0, 0, null), goals, today: TODAY }), "gauge"), undefined);
  assert.equal(byId(weekFrame({ summary: summary(10, 0, null), goals: { weeklyKm: 0, yearlyKm: 0 }, today: TODAY }), "track"), undefined);
});

test("the year's marker shows where the goal's pace is today, and the line says how far off", () => {
  // 331 days of 365 gone on November 28th: 1360.3 km of 1500 expected.
  const pace = yearPace(1234.5, 1500, TODAY);
  assert.equal(Math.round(pace.expected), 1360);
  assert.equal(pace.delta, -126);
  assert.equal(yearPace(0, 1500, dayNumber("2026-01-01")!).delta, 0);

  const behind = yearFrame({ summary: summary(0, 1234.5, null), goals: DEFAULT_GOALS, today: TODAY });
  assert.equal((byId(behind, "marker") as { x: number }).x, 65);
  assert.equal((byId(behind, "context") as TextElement).text, "-126 KM");
  assert.equal((byId(behind, "context") as TextElement).color, "#FF9F1AFF");

  const ahead = yearFrame({ summary: summary(0, 1400, null), goals: DEFAULT_GOALS, today: TODAY });
  assert.equal((byId(ahead, "context") as TextElement).text, "+40 KM");
  assert.equal((byId(ahead, "context") as TextElement).color, "#40FF70FF");

  const firstDay = yearFrame({ summary: summary(0, 0, null), goals: DEFAULT_GOALS, today: dayNumber("2026-01-01")! });
  assert.equal((byId(firstDay, "marker") as { x: number }).x, 0);
});

test("the last activity: distance, pace or speed, climbing; the label and the date stay put across pages", () => {
  const view = (last: LastActivity): StatsView => ({ summary: summary(0, 0, last), goals: DEFAULT_GOALS, today: TODAY });
  const texts = (last: LastActivity, page: number) => frontTexts(lastFrame(view(last), page)).map((el) => [el.id, el.text]);

  assert.deepEqual(lastPages(run), ["distance", "pace", "climb"]);
  assert.deepEqual(texts(run, 0).filter(([id]) => id === "big" || id === "unit"), [["big", "10.2"], ["unit", "km"]]);
  assert.deepEqual(texts(run, 1).filter(([id]) => id === "big" || id === "unit"), [["big", "5:06"], ["unit", "/km"]]);
  assert.deepEqual(texts(run, 2).filter(([id]) => id === "big" || id === "unit"), [["big", "+85"], ["unit", "m"]]);
  assert.deepEqual(texts(run, 3), texts(run, 0));

  const ride = { ...run, sport: "Ride", km: 64.3, moving_s: 8160 };
  assert.deepEqual(texts(ride, 1).filter(([id]) => id === "big" || id === "unit"), [["big", "28"], ["unit", "km/h"]]);

  for (const last of LASTS.filter((l): l is LastActivity => l !== null)) {
    const pages = lastPages(last).map((_, page) => frontTexts(lastFrame(view(last), page)));
    const fixed = (els: TextElement[]) => JSON.stringify(els.filter((el) => el.id === "label" || el.id === "context"));
    for (const page of pages) assert.equal(fixed(page), fixed(pages[0]!), `${last.sport} ${last.km} km`);
  }

  // Yesterday does not fit next to "10.2 km" on the first page: the weekday, on every page.
  assert.equal(texts(run, 2).find(([id]) => id === "context")![1], "FRI");
  const zero = { ...run, km: 0, pace_s_per_km: null, elev_m: 0 };
  assert.deepEqual(lastPages(zero), ["distance"]);
  assert.equal(byId(lastFrame(view(zero), 0), "dot0"), undefined);
});

test("no activity yet", () => {
  const elements = lastFrame({ summary: summary(0, 0, null), goals: DEFAULT_GOALS, today: TODAY }, 0);
  assert.deepEqual(frontTexts(elements).map((el) => el.text), ["--", "LAST", "NO ACTIVITY"]);
});

test("pairing: the code for 3 s, then the address long enough to scroll through once", () => {
  const address = "stridebar.thomascarvalho.workers.dev";
  assert.deepEqual(pairingPage(0, address), { page: "code", msLeft: 3000 });
  assert.equal(pairingPage(3000, address).page, "address");
  const cycle = 3000 + pairingPage(3000, address).msLeft;
  assert.ok(cycle > 6000);
  assert.equal(pairingPage(cycle, address).page, "code");

  assertLayout(pairingFrame("K7F29Q", address, "code"), "pairing code");
  const page = pairingFrame("K7F29Q", address, "address");
  assertLayout(page, "pairing address");
  const scrolling = byId(page, "address") as TextElement;
  assert.equal(scrolling.width, 71);
  assert.ok(scrolling.scroll_rate! > 0);
});

test("hello, loading and retrying fit the front", () => {
  for (const name of ["Alex", "Thomas", "Jean-Baptiste", "Marie Claire", "Zoe", "Lea", "Bartholomew", "", "  ", "X Æ A-12", "Benoît"]) {
    assertLayout(helloFrame(name), `hello ${name}`);
    assert.ok(frontTexts(helloFrame(name)).length === 1, `hello ${name}: no message`);
  }
  assert.equal(frontTexts(helloFrame("Alex"))[0]!.text, "HI ALEX!");
  assert.equal(frontTexts(helloFrame("Benoît"))[0]!.text, "HI BENOIT!");
  assert.equal(frontTexts(helloFrame("Roberto"))[0]!.font, "bold");
  assert.equal(frontTexts(helloFrame("  "))[0]!.text, "HELLO!");
  for (const what of ["loading", "pairing"] as const) {
    for (const failures of [0, 1, 4]) assertLayout(waitingFrame(what, failures, 20_000), `${what} ${failures}`);
  }
  assert.equal(frontTexts(waitingFrame("loading", 2, 15_000))[0]!.text, "RETRYING");
});

test("the race screen fits, whatever the name and the days left", () => {
  for (const name of ["", "Paris Marathon", "UTMB", "Marathon de Paris - Schneider Electric", "Ironman 70.3 Nice", "10K", "Séries à Fontainebleau"]) {
    for (const left of [0, 1, 9, 42, 134, 999, 1500]) {
      assertLayout(raceFrame({ name, day: TODAY + left }, TODAY, ["help"]), `race "${name}" in ${left} days`);
    }
  }
  const texts = (name: string, left: number) => frontTexts(raceFrame({ name, day: TODAY + left }, TODAY, [])).map((el) => el.text);
  assert.deepEqual(texts("UTMB", 112), ["112", "days", "RACE", "UTMB"]);
  assert.deepEqual(texts("", 1), ["1", "day", "RACE", "TO GO"]);
  assert.deepEqual(texts("Paris Marathon", 0), ["RACE DAY"]);
  const long = frontTexts(raceFrame({ name: "Marathon de Paris", day: TODAY + 134 }, TODAY, [])).find((el) => el.id === "context")!;
  assert.equal(long.text, "MARATHON DE PARIS");
  assert.ok(long.scroll_rate! > 0);
  assert.equal(raceText("Séries à Fontainebleau!"), "SERIES A FONTAINEBLEAU");
});

test("the confirmation fits", () => {
  for (const failed of [false, true]) assertLayout(confirmFrame(failed), `confirm ${failed}`);
  assertLayout(unlinkingFrame(), "unlinking");
});

test("displayName keeps what the fonts can draw", () => {
  assert.equal(displayName("Benoît"), "BENOIT");
  assert.equal(displayName("José María"), "JOSE MARIA");
  assert.equal(displayName("李"), "");
  assert.equal(displayName("O'Brien"), "OBRIEN");
});

test("without a goal, the week and the year show how many activities, when it fits", () => {
  const none = { weeklyKm: 0, yearlyKm: 0 };
  const context = (elements: DisplayElement[]) => (byId(elements, "context") as TextElement | undefined)?.text;
  const week = (km: number, count: number, sport?: "run" | "ride" | "all") =>
    context(weekFrame({ summary: { ...summary(km, 0, null), week: { km, count, elev_m: 0, moving_s: 0 } }, goals: none, today: TODAY, sport }));
  const year = (km: number, count: number, sport?: "run" | "ride" | "all") =>
    context(yearFrame({ summary: { ...summary(0, km, null), ytd: { km, count } }, goals: none, today: TODAY, sport }));

  assert.equal(countLine(1, "run"), "1 run");
  assert.equal(countLine(3, "ride"), "3 rides");
  assert.equal(countLine(0, "all"), "0 outings");

  assert.equal(week(23.4, 3), "3 runs");
  assert.equal(week(23.4, 1, "ride"), "1 ride");
  assert.equal(week(23.4, 5, "all"), "5 outings");
  assert.equal(week(99.9, 12, "all"), undefined);
  assert.equal(year(470, 58), "58 runs");
  // The tightest common case: four-digit kilometres, three-digit count.
  assert.equal(year(1234.5, 142), "142 runs");
  assert.equal(year(4210.2, 96, "ride"), "96 rides");
  // Too long next to the figure: no line rather than a crowded one.
  assert.equal(year(1234.5, 142, "all"), undefined);

  for (const sport of ["run", "ride", "all"] as const) {
    for (const km of DISTANCES) {
      for (const count of [0, 1, 9, 42, 142, 1500]) {
        assertLayout(weekFrame({ summary: { ...summary(km, 0, null), week: { km, count, elev_m: 0, moving_s: 0 } }, goals: none, today: TODAY, sport }), `week ${km} ${count} ${sport}`);
        assertLayout(yearFrame({ summary: { ...summary(0, km, null), ytd: { km, count } }, goals: none, today: TODAY, sport }), `year ${km} ${count} ${sport}`);
      }
    }
  }
});
