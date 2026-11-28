import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayElement, RectangleElement, TextElement } from "../shared/device.ts";
import { dateOf, dayNumber } from "../src/calendar.ts";
import { measured } from "../src/fonts.ts";
import { crowds, extent, inside } from "../src/screens/common.ts";
import { pairingFrame, pairingPage } from "../src/screens/pairing.ts";
import { confirmFrame, displayName, helloFrame, unlinkingFrame, waitingFrame } from "../src/screens/messages.ts";
import { countLine, lastFrame, lastPages, monthFrame, monthPages, streakFrame, trendFrame, weekFrame, weeklyAverage, yearFrame, yearPages, yearPace, type StatsView } from "../src/screens/stats.ts";
import { demoRide, demoSummary } from "../src/demo.ts";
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

const GOAL_30_1500 = { weeklyKm: 30, yearlyKm: 1500 };

test("the week's gauge fills towards the goal and turns green once it is reached", () => {
  const goals = { weeklyKm: 30, yearlyKm: 1500 };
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

  const behind = yearFrame({ summary: summary(0, 1234.5, null), goals: GOAL_30_1500, today: TODAY });
  assert.equal((byId(behind, "marker") as { x: number }).x, 65);
  assert.equal((byId(behind, "context") as TextElement).text, "-126 KM");
  assert.equal((byId(behind, "context") as TextElement).color, "#FF9F1AFF");

  const ahead = yearFrame({ summary: summary(0, 1400, null), goals: GOAL_30_1500, today: TODAY });
  assert.equal((byId(ahead, "context") as TextElement).text, "+40 KM");
  assert.equal((byId(ahead, "context") as TextElement).color, "#40FF70FF");

  const firstDay = yearFrame({ summary: summary(0, 0, null), goals: GOAL_30_1500, today: dayNumber("2026-01-01")! });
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


const backText = (elements: DisplayElement[], id: string) => (elements.find((el) => el.display === "back" && el.id === id) as TextElement | undefined)?.text;
const rects = (elements: DisplayElement[], prefix: string) =>
  front(elements).filter((el): el is RectangleElement => el.type === "rectangle" && el.id.startsWith(prefix));

test("the week's days as bars: Monday first, today in white, a dim dot for a day without", () => {
  // Saturday November 28th: index 5.
  const s = { ...summary(23.4, 0, null), days: [8, 0, 5.2, 0, 10.2, 0, 0] };
  const elements = weekFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY });
  assertLayout(elements, "week bars");
  const days = rects(elements, "day");
  assert.equal(days.length, 7);
  // Every bar right of the figure and its unit, on the bottom row.
  assert.ok(days.every((d) => d.x >= 44 && d.x + d.width - 1 <= 71 && d.y + d.height - 1 === 15));
  assert.equal(days[4]!.height, 8, "the biggest day is full height");
  assert.equal(days[1]!.height, 1);
  assert.equal(days[1]!.fill_colors[0], "#FFFFFF28");
  assert.equal(days[5]!.fill_colors[0], "#FFFFFF28", "today without a run yet is a dot");
  const withToday = weekFrame({ summary: { ...s, days: [8, 0, 5.2, 0, 10.2, 3, 0] }, goals: DEFAULT_GOALS, today: TODAY });
  assert.equal(rects(withToday, "day")[5]!.fill_colors[0], "#FFFFFFFF");
  assert.equal(rects(withToday, "day")[4]!.fill_colors[0], "#FF9F1AFF");

  // With a goal, the bars stand on row 13 and the gauge takes row 15.
  const goal = weekFrame({ summary: s, goals: { weeklyKm: 30, yearlyKm: 0 }, today: TODAY });
  assert.ok(rects(goal, "day").every((d) => d.y + d.height - 1 === 13));
  assert.equal((byId(goal, "gauge") as RectangleElement).y, 15);
});

test("the 12 weeks: the average of the complete ones, the current one in white", () => {
  const weeks = [28.1, 31.4, 0, 22.5, 35.2, 30.8, 41, 26.3, 33.9, 38.6, 29.4, 12];
  assert.equal(Math.round(weeklyAverage(weeks)), 29);
  const elements = trendFrame({ summary: { ...summary(12, 0, null), weeks }, goals: DEFAULT_GOALS, today: TODAY });
  assertLayout(elements, "trend");
  const columns = rects(elements, "wk");
  assert.equal(columns.length, 12);
  assert.equal(columns[11]!.fill_colors[0], "#FFFFFFFF");
  assert.equal(columns[6]!.height, 15, "the best week is the whole height");
  assert.ok(columns.every((c) => c.x >= 49 && c.x + c.width - 1 <= 71 && c.y + c.height - 1 === 15));
  assert.deepEqual(frontTexts(elements).map((el) => el.text), ["29 KM", "WEEKLY AVG"]);
  // The average's line, behind the columns: drawn before them, at 29/41 of the height.
  const line = byId(elements, "avgline") as RectangleElement;
  assert.equal(line.y, 15 - Math.ceil((15 * weeklyAverage(weeks)) / 41) + 1);
  assert.ok(elements.indexOf(line) < elements.indexOf(columns[0]!));
  // Big averages (rides) still leave the columns room.
  for (const avg of [0, 9, 113, 999]) {
    const frame = trendFrame({ summary: { ...summary(0, 0, null), weeks: new Array(12).fill(avg) }, goals: DEFAULT_GOALS, today: TODAY });
    assertLayout(frame, `trend ${avg}`);
    assert.ok(frontTexts(frame).every((el) => extent(el).right + 3 < 49), `trend ${avg}: a text runs into the columns`);
  }
});

test("the month, named after itself, in cyan, with a dot per day up to today", () => {
  // November 28th: 28 dots, the 30 days' last two still to come.
  const month_days = Array.from({ length: 30 }, (_, i) => (i % 3 === 0 ? 5 : 0));
  const elements = monthFrame({ summary: { ...summary(0, 0, null), month: { km: 84.6, count: 11 }, month_days }, goals: DEFAULT_GOALS, today: TODAY });
  assertLayout(elements, "month");
  assert.deepEqual(frontTexts(elements).map((el) => el.text), ["84.6", "km", "NOV", "11 runs"]);
  assert.equal(frontTexts(elements)[0]!.color, "#30C8FFFF");
  const dots = rects(elements, "mday");
  assert.equal(dots.length, 28);
  assert.deepEqual([dots[0]!.fill_colors[0], dots[1]!.fill_colors[0], dots[27]!.fill_colors[0]], ["#30C8FFFF", "#FFFFFF28", "#FFFFFFFF"]);
  assert.ok(dots.every((d) => d.y === 15 && d.x + d.width - 1 <= 71));
});

test("the month cycles through its distance, climbing and time too", () => {
  const s = { ...summary(0, 0, null), month: { km: 84.6, count: 11, elev_m: 760, moving_s: 27_900 } };
  assert.deepEqual(monthPages(s), ["total", "climb", "time"]);
  const page = (i: number) => frontTexts(monthFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY }, i)).map((el) => el.text);
  assert.deepEqual(page(1), ["760", "m", "NOV", "climb"]);
  assert.deepEqual(page(2), ["7.8", "h", "NOV", "moving"]);
  for (const i of [0, 1, 2]) assertLayout(monthFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY }, i), `month page ${i}`);
  assert.deepEqual(monthPages({ ...summary(0, 0, null), month: { km: 3, count: 1 } }), ["total"]);
});

test("the year in gold, with a segment per month up to the current one", () => {
  const months = [96, 0, 121, 133, 118, 142, 87, 110, 125, 131, 128, 0];
  const s = { ...summary(0, 1234.5, null), months };
  const elements = yearFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY }, 0);
  assertLayout(elements, "year strip");
  assert.equal(frontTexts(elements)[0]!.color, "#FFC83DFF");
  const segments = rects(elements, "mon");
  assert.equal(segments.length, 11, "January to November");
  assert.deepEqual([segments[0]!.fill_colors[0], segments[1]!.fill_colors[0], segments[10]!.fill_colors[0]], ["#FFC83DFF", "#FFFFFF28", "#FFFFFFFF"]);
  assert.equal(byId(elements, "dot0"), undefined, "the strip takes the page marks' row");
  // With a goal, the gauge has the row.
  assert.equal(rects(yearFrame({ summary: s, goals: GOAL_30_1500, today: TODAY }, 0), "mon").length, 0);
});

test("the year cycles through its total, its climbing and its moving time", () => {
  const s = { ...summary(0, 1234.5, null), ytd: { km: 1234.5, count: 142, elev_m: 8450, moving_s: 412_800, longest_km: 42.2, longest_date: "2026-04-12" } };
  assert.deepEqual(yearPages(s), ["total", "climb", "time"]);
  assert.deepEqual(yearPages(summary(0, 10, null)), ["total"]);
  const page = (i: number, goals = DEFAULT_GOALS) => frontTexts(yearFrame({ summary: s, goals, today: TODAY }, i)).map((el) => el.text);
  assert.deepEqual(page(0), ["1235", "km", "YEAR", "142 runs"]);
  assert.deepEqual(page(1), ["8450", "m", "YEAR", "climb"]);
  assert.deepEqual(page(2), ["115", "h", "YEAR", "moving"]);
  // With a goal: the pace on the first page, the gauge on every page and no page marks.
  assert.equal(page(0, { weeklyKm: 0, yearlyKm: 1500 })[3], "-126 KM");
  const withGoal = yearFrame({ summary: s, goals: { weeklyKm: 0, yearlyKm: 1500 }, today: TODAY }, 1);
  assert.ok(byId(withGoal, "gauge") !== undefined && byId(withGoal, "dot0") === undefined);
  for (const i of [0, 1, 2]) {
    assertLayout(yearFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY }, i), `year page ${i}`);
    assertLayout(yearFrame({ summary: s, goals: { weeklyKm: 0, yearlyKm: 1500 }, today: TODAY }, i), `year page ${i} with a goal`);
  }
  // The label stays the same on every page, in bold.
  assert.equal((byId(yearFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY }, 1), "label") as TextElement).font, "bold");
  const labels = [0, 1, 2].map((i) => JSON.stringify(byId(yearFrame({ summary: s, goals: DEFAULT_GOALS, today: TODAY }, i), "label")));
  assert.equal(new Set(labels).size, 1);
});

test("the streak", () => {
  const streak = (weeks: number, more = false, sport?: "run" | "ride" | "all") =>
    streakFrame({ summary: { ...summary(0, 0, null), streak: { weeks, more } }, goals: DEFAULT_GOALS, today: TODAY, sport });
  for (const [weeks, more] of [[0, false], [1, false], [8, false], [48, true], [123, true]] as const) assertLayout(streak(weeks, more), `streak ${weeks}`);
  assert.deepEqual(frontTexts(streak(8)).map((el) => el.text), ["8", "WEEKS", "IN A ROW"]);
  assert.deepEqual(frontTexts(streak(1)).slice(0, 2).map((el) => el.text), ["1", "WEEK"]);
  assert.deepEqual(frontTexts(streak(0)).map((el) => el.text), ["0", "WEEKS", "NO STREAK"]);
  assert.equal(frontTexts(streak(48, true))[0]!.text, "48+");
  assert.equal(frontTexts(streak(0))[0]!.color, "#FFFFFF80");
  assert.equal(backText(streak(0, false, "ride"), "b_detail"), "One ride this week starts one");

  // The 12 weeks along the bottom: green when active, white for the current one, a dim segment for a week without.
  const weeks = [5, 0, 3, 4, 6, 2, 8, 1, 5, 3, 7, 4];
  const shown = streakFrame({ summary: { ...summary(0, 0, null), weeks, streak: { weeks: 10, more: false } }, goals: DEFAULT_GOALS, today: TODAY });
  assertLayout(shown, "streak with weeks");
  const segments = rects(shown, "seg");
  assert.equal(segments.length, 12);
  assert.deepEqual([segments[0]!.fill_colors[0], segments[1]!.fill_colors[0], segments[11]!.fill_colors[0]], ["#40FF70FF", "#FFFFFF28", "#FFFFFFFF"]);
  assert.ok(segments.every((seg) => seg.y === 15 && seg.x + seg.width - 1 <= 71));
});

test("the last activity shows its PRs in green and its kudos", () => {
  const last = { ...run, pr_count: 2, achievements: 5, kudos: 14 };
  assert.deepEqual(lastPages(last), ["distance", "pace", "climb", "records", "kudos"]);
  const view: StatsView = { summary: summary(0, 0, last), goals: DEFAULT_GOALS, today: TODAY };
  const records = frontTexts(lastFrame(view, 3));
  assert.deepEqual(records.slice(0, 2).map((el) => el.text), ["2", "PRs"]);
  assert.equal(records[0]!.color, "#40FF70FF");
  assert.deepEqual(frontTexts(lastFrame(view, 4)).slice(0, 2).map((el) => el.text), ["14", "kudos"]);
  assert.equal(frontTexts(lastFrame({ ...view, summary: summary(0, 0, { ...last, pr_count: 1 }) }, 3))[1]!.text, "PR");
  for (let i = 0; i < 5; i++) assertLayout(lastFrame(view, i), `last page ${i}`);
  assert.match(backText(lastFrame(view, 0), "b_detail")!, /2 PRs, 14 kudos/);
});

test("every screen of both demo athletes fits, on every day of the week", () => {
  for (let day = TODAY; day < TODAY + 7; day++) {
    for (const s of [demoSummary(day), demoRide(day)]) {
      const view: StatsView = { summary: s, goals: DEFAULT_GOALS, today: day, sport: s.last?.sport === "Ride" ? "ride" : "run" };
      assertLayout(weekFrame(view), `demo week ${day}`);
      assertLayout(trendFrame(view), "demo trend");
      assertLayout(monthFrame(view), "demo month");
      assertLayout(streakFrame(view), "demo streak");
      yearPages(s).forEach((_, i) => assertLayout(yearFrame(view, i), `demo year ${i}`));
      lastPages(s.last).forEach((_, i) => assertLayout(lastFrame(view, i), `demo last ${i}`));
      // The demo's week agrees with its days.
      assert.equal(Math.round((s.days ?? []).reduce((a, b) => a + b, 0) * 10) / 10, s.week.km);
    }
  }
});

test("the logo beside the waiting words and the pairing code, clear of them", () => {
  const frames = [
    waitingFrame("loading", 0, 0),
    waitingFrame("pairing", 0, 0),
    waitingFrame("loading", 3, 20_000),
    pairingFrame("K7F29Q", "x.workers.dev", "code"),
    pairingFrame("WMWMWM", "x.workers.dev", "code"),
  ];
  for (const elements of frames) {
    const icon = byId(elements, "logo");
    assert.ok(icon !== undefined && icon.type === "image" && icon.path === "appmeta/icon_front_8x8.png");
    assertLayout(elements, "logo frame");
    assert.ok(frontTexts(elements).every((el) => extent(el).left >= 11), "a text runs into the logo");
  }
});
