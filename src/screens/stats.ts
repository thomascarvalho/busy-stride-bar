// The stats screens, for both displays: the week, the next workout and the race of the training
// plan, the last 12 weeks, the month, the year, the streak and the last activity. Everything comes from the athlete's Strava
// activities, but the plan, from their Runna calendar through the backend. Pure.

import type { DisplayElement, TextElement } from "@shared/device";
import { dayNumber, weekday, yearProgress } from "../calendar.ts";
import { aheadDay, formatElevation, formatHours, formatKm, formatMoving, formatPace, formatSpeed, relativeDay } from "../format.ts";
import type { Sport } from "../settings.ts";
import { isRide, type Goals, type LastActivity, type Plan, type PlanWorkout, type Summary } from "../summary.ts";
import { back, bars, bigLeft, box, COLORS, context, FRONT, gauge, label, span, STATS_HELP, strip, text, unitAfter } from "./common.ts";

/** What every stats screen is drawn from. */
export interface StatsView {
  summary: Summary;
  goals: Goals;
  /** Today where the bar is, in days since 1970-01-01. */
  today: number;
  /** The back's lines of help; the controls by default. */
  help?: readonly string[];
  /** Which activities the summary counts: the word for them. Running by default. */
  sport?: Sport;
}

const WORDS: Record<Sport, [string, string]> = { run: ["run", "runs"], ride: ["ride", "rides"], all: ["outing", "outings"] };

/**
 * How many activities: "3 runs", "1 ride", "12 outings". In lower case, narrower in `tiny`:
 * "142 runs" fits next to "1235 km".
 */
export function countLine(count: number, sport: Sport = "run"): string {
  const [one, many] = WORDS[sport];
  return `${count} ${count === 1 ? one : many}`;
}

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Sun 12 Apr", for the back. */
function longDate(day: number): string {
  const date = new Date(day * 86_400_000);
  const month = MONTH_NAMES[date.getUTCMonth()]!.slice(0, 3);
  return `${DAY_NAMES[date.getUTCDay()]} ${date.getUTCDate()} ${month}`;
}

/** A big figure and its unit. */
interface Figure {
  value: string;
  unit: string;
}

function figureTexts({ value, unit }: Figure, color: string): TextElement[] {
  const big = bigLeft("big", value, color);
  return unit === "" ? [big] : [big, unitAfter(big, "unit", unit, COLORS.dim)];
}

/**
 * A big figure with its unit, then the label and the context line wherever they still fit. With
 * several pages, the label and the line are chosen to fit on every one of them, so they stay put
 * while the figure changes.
 */
function figure(
  shown: Figure,
  color: string,
  name: string,
  lines: readonly string[],
  lineColor: string,
  pages: readonly Figure[] = [shown],
  /** False when the line is the page's own, and changes with it anyway. */
  lineOnEveryPage = true,
): TextElement[] {
  const all = pages.map((page) => figureTexts(page, color));
  const placed = figureTexts(shown, color);

  const labelFont = (["bold", "tiny"] as const).find((font) => all.every((texts) => label(name, texts, [font]).length > 0));
  const named = labelFont === undefined ? [] : label(name, placed, [labelFont]);
  placed.push(...named);

  const checked = lineOnEveryPage ? all : [figureTexts(shown, color)];
  const line = lines.find((value) => checked.every((texts) => context([value], lineColor, [...texts, ...named]).length > 0));
  if (line !== undefined) placed.push(...context([line], lineColor, placed));
  return placed;
}

/** Small marks on the bottom row, one per page, the current one lit. */
function pageDots(count: number, current: number): DisplayElement[] {
  if (count < 2) return [];
  return Array.from({ length: count }, (_, i) => box("front", `dot${i}`, i === current ? COLORS.plain : COLORS.track, FRONT.left + i * 3, 15, 2, 1));
}

/** The week's seven days as columns on the right, Monday first: 3 columns wide, today in white. */
const DAY_BARS = { barWidth: 3, gap: 1, top: 8 };
const DAY_BARS_X = FRONT.right - (7 * (DAY_BARS.barWidth + DAY_BARS.gap) - DAY_BARS.gap) + 1;

export function weekFrame({ summary, goals, today, help = STATS_HELP, sport }: StatsView): DisplayElement[] {
  const { km, count, elev_m, moving_s } = summary.week;
  const goal = goals.weeklyKm;
  const reached = goal > 0 && km >= goal;
  const value = `${formatKm(km)} km${goal > 0 ? ` of ${goal} km` : ""}`;
  const backPart = back("THIS WEEK", value, `${countLine(count, sport)}, ${formatMoving(moving_s)}, ${formatElevation(elev_m)} m`, help);
  const goalGauge = goal > 0 ? gauge(km, goal, reached ? COLORS.good : COLORS.accent) : [];

  // Without the days (a summary from before them), the figure with its label and line only.
  if (summary.days === undefined) {
    return [...figure({ value: formatKm(km), unit: "km" }, COLORS.week, "WEEK", goal > 0 ? [`OF ${goal}`] : [countLine(count, sport)], reached ? COLORS.good : COLORS.dim), ...goalGauge, ...backPart];
  }

  const todayIndex = weekday(today);
  // The gauge, when there is a goal, takes the bottom row.
  const bottom = goal > 0 ? 13 : 15;
  return [
    ...figureTexts({ value: formatKm(km), unit: "km" }, COLORS.week),
    text("front", "label", "WEEK", "tiny", COLORS.dim, FRONT.right, 4, "mid_right"),
    // Days still to come have no km: they show as dim dots, like a day without an activity.
    ...bars("day", summary.days, { x: DAY_BARS_X, bottom, height: bottom - DAY_BARS.top + 1, barWidth: DAY_BARS.barWidth, gap: DAY_BARS.gap }, (i) =>
      i === todayIndex ? COLORS.plain : COLORS.week,
    ),
    ...goalGauge,
    ...backPart,
  ];
}

/** The last 12 weeks as columns on the right, the whole height of the front, the current one in white. */
const WEEK_BARS = { barWidth: 1, gap: 1, top: 1, bottom: 15 };
const WEEK_BARS_X = FRONT.right - (12 * (WEEK_BARS.barWidth + WEEK_BARS.gap) - WEEK_BARS.gap) + 1;

/** The average of the complete weeks: the current one is still under way. */
export function weeklyAverage(weeks: readonly number[]): number {
  const complete = weeks.slice(0, -1);
  return complete.length === 0 ? 0 : complete.reduce((a, b) => a + b, 0) / complete.length;
}

/**
 * Said in words on the left, "15 KM" over "WEEKLY AVG", and the 12 weeks as thin columns on the
 * right, over a dim line at the average's height: a small trend chart.
 */
export function trendFrame({ summary, help = STATS_HELP }: StatsView): DisplayElement[] {
  const weeks = summary.weeks ?? [];
  const mean = weeklyAverage(weeks);
  const average = Math.round(mean);
  const best = Math.max(0, ...weeks);
  const height = WEEK_BARS.bottom - WEEK_BARS.top + 1;

  const line =
    best > 0 && mean > 0
      ? [box("front", "avgline", COLORS.average, WEEK_BARS_X, WEEK_BARS.bottom - Math.max(1, Math.ceil((height * mean) / best)) + 1, FRONT.right - WEEK_BARS_X + 1, 1)]
      : [];

  return [
    text("front", "big", `${average} KM`, "bold", COLORS.trend, FRONT.left, 0, "top_left"),
    text("front", "label", "WEEKLY AVG", "tiny", COLORS.dim, FRONT.left, 12, "mid_left"),
    // The line first: the columns are drawn over it.
    ...line,
    ...bars("wk", weeks, { x: WEEK_BARS_X, bottom: WEEK_BARS.bottom, height, barWidth: WEEK_BARS.barWidth, gap: WEEK_BARS.gap }, (i) =>
      i === weeks.length - 1 ? COLORS.plain : COLORS.trend,
    ),
    ...back("12 WEEKS", `${average} km a week on average`, `Best ${formatKm(best)} km, this week ${formatKm(weeks[weeks.length - 1] ?? 0)} km`, help),
  ];
}

/** A slot for an activity in the bottom strips: the screen's colour, white for the current one, dim without one. */
function slotColor(km: number, current: boolean, color: string): string {
  if (km <= 0) return COLORS.track;
  return current ? COLORS.plain : color;
}

/** The pages the month and the year cycle through: the distance, then the climbing and the moving time when known. */
export type PeriodPage = "total" | "climb" | "time";

function periodPages(elev: number | undefined, moving: number | undefined): PeriodPage[] {
  const pages: PeriodPage[] = ["total"];
  if ((elev ?? 0) > 0) pages.push("climb");
  if ((moving ?? 0) > 0) pages.push("time");
  return pages;
}

export function monthPages(summary: Summary): PeriodPage[] {
  return periodPages(summary.month?.elev_m, summary.month?.moving_s);
}

/** A period page's big figure: the kilometres, the metres climbed (no "+", narrower) or the hours. */
function periodFigure(page: PeriodPage, km: number, elev: number, moving: number): Figure {
  if (page === "climb") return { value: String(Math.round(elev)), unit: "m" };
  if (page === "time") return formatHours(moving);
  return { value: formatKm(km), unit: "km" };
}

export function monthFrame({ summary, today, help = STATS_HELP, sport }: StatsView, pageIndex = 0): DisplayElement[] {
  const month = summary.month ?? { km: 0, count: 0 };
  const elev = month.elev_m ?? 0;
  const moving = month.moving_s ?? 0;
  const date = new Date(today * 86_400_000);
  const index = date.getUTCMonth();
  const todayIndex = date.getUTCDate() - 1;
  const pages = monthPages(summary);
  const page = pages[pageIndex % pages.length]!;
  const figures = pages.map((each) => periodFigure(each, month.km, elev, moving));
  const line = page === "total" ? countLine(month.count, sport) : page === "climb" ? "climb" : "moving";
  // One dot per day of the month up to today, cyan when there was an activity: the month at a glance.
  const days = summary.month_days ?? [];
  const backValue =
    page === "climb" ? `${formatElevation(elev)} m climbed` : page === "time" ? `${formatMoving(moving)} on the move` : `${formatKm(month.km)} km`;
  return [
    ...figure(figures[pages.indexOf(page)]!, COLORS.month, MONTHS[index]!, [line], COLORS.plain, figures, false),
    ...strip("mday", days.length, { x: FRONT.left, width: 1, gap: 1 }, (i) => (i > todayIndex ? null : slotColor(days[i] ?? 0, i === todayIndex, COLORS.month))),
    ...back(MONTH_NAMES[index]!.toUpperCase(), backValue, countLine(month.count, sport), help),
  ];
}

/** Where the athlete should be by the start of today to reach the year's goal on December 31st, and how far off they are. */
export function yearPace(km: number, goal: number, today: number): { expected: number; delta: number } {
  const { elapsed, length } = yearProgress(today);
  const expected = (goal * elapsed) / length;
  return { expected, delta: Math.round(km - expected) };
}

export function yearPages(summary: Summary): PeriodPage[] {
  return periodPages(summary.ytd.elev_m, summary.ytd.moving_s);
}

export function yearFrame({ summary, goals, today, help = STATS_HELP, sport }: StatsView, pageIndex = 0): DisplayElement[] {
  const { km, count } = summary.ytd;
  const elev = summary.ytd.elev_m ?? 0;
  const moving = summary.ytd.moving_s ?? 0;
  const goal = goals.yearlyKm;
  const pages = yearPages(summary);
  const page = pages[pageIndex % pages.length]!;

  // No "+" on the climbing: without it, "YEAR" stays in bold on every page.
  const figures = pages.map((each) => periodFigure(each, km, elev, moving));
  const shown = figures[pages.indexOf(page)]!;

  let lines: string[];
  let lineColor: string = COLORS.dim;
  let extra: DisplayElement[] = [];
  let backValue = `${formatKm(km)} km${goal > 0 ? ` of ${goal} km` : ""}`;
  let backDetail = countLine(count, sport);

  if (goal > 0) {
    const { expected, delta } = yearPace(km, goal, today);
    const ahead = delta >= 0;
    const marker = Math.min(FRONT.width - 1, Math.max(0, Math.floor((FRONT.width * expected) / goal)));
    extra = [...gauge(km, goal, km >= goal ? COLORS.good : COLORS.accent), box("front", "marker", COLORS.marker, marker, 15, 1, 1)];
    backDetail = `${countLine(count, sport)}, ${Math.abs(delta)} km ${ahead ? "ahead" : "behind"}`;
    if (page === "total") {
      const off = `${ahead ? "+" : "-"}${Math.abs(delta)}`;
      lines = [`${off} KM`, off];
      lineColor = ahead ? COLORS.good : COLORS.accent;
    } else lines = [];
  } else {
    lines = page === "total" ? [countLine(count, sport)] : [];
    // White, not grey like the unit next to it: "km 142 runs" would read as one word.
    lineColor = COLORS.plain;
  }

  if (page === "climb") {
    lines = ["climb"];
    backValue = `${formatElevation(elev)} m climbed`;
    backDetail = `In ${countLine(count, sport)}`;
  } else if (page === "time") {
    lines = ["moving"];
    backValue = `${formatMoving(moving)} on the move`;
    backDetail = `In ${countLine(count, sport)}`;
  }

  // The months along the bottom, gold when there was an activity, up to the current one. The
  // bottom row is the gauge's when there is a goal, and the page marks' without the months.
  const monthIndex = new Date(today * 86_400_000).getUTCMonth();
  const months = summary.months;
  const bottom =
    goal > 0
      ? extra
      : months !== undefined
        ? strip("mon", 12, { x: FRONT.left, width: 5, gap: 1 }, (i) => (i > monthIndex ? null : slotColor(months[i] ?? 0, i === monthIndex, COLORS.year)))
        : pageDots(pages.length, pages.indexOf(page));

  return [
    ...figure(shown, COLORS.year, "YEAR", lines, lineColor, figures, false),
    ...bottom,
    ...back("THIS YEAR", backValue, backDetail, help),
  ];
}

/** The 12 weeks as segments along the bottom row, 5 columns each: active in green, the current one in white once it counts. */
const STREAK_SEGMENTS = { x: 1, width: 5, gap: 1, y: 15 };

export function streakFrame({ summary, help = STATS_HELP, sport = "run" }: StatsView): DisplayElement[] {
  const { weeks, more } = summary.streak ?? { weeks: 0, more: false };
  const value = `${weeks}${more ? "+" : ""}`;
  const one = WORDS[sport][0];

  // "9  WEEKS / IN A ROW", read as one phrase: the number, then the words beside it.
  const big = bigLeft("big", value, weeks > 0 ? COLORS.good : COLORS.dim);
  const x = span(big).to + 4;
  const words = [
    text("front", "label", weeks === 1 ? "WEEK" : "WEEKS", "bold", COLORS.plain, x, 0, "top_left"),
    text("front", "context", weeks > 0 ? "IN A ROW" : "NO STREAK", "tiny", COLORS.dim, x, 12, "mid_left"),
  ];

  const segments = (summary.weeks ?? []).map((km, i, all) => {
    const current = i === all.length - 1;
    const color = km <= 0 ? COLORS.track : current ? COLORS.plain : COLORS.good;
    return box("front", `seg${i}`, color, STREAK_SEGMENTS.x + i * (STREAK_SEGMENTS.width + STREAK_SEGMENTS.gap), STREAK_SEGMENTS.y, STREAK_SEGMENTS.width, 1);
  });

  return [
    big,
    ...words,
    ...segments,
    ...back(
      "STREAK",
      weeks > 0 ? `${value} ${weeks === 1 ? "week" : "weeks"} in a row` : "No streak yet",
      weeks > 0 ? `With at least one ${one} every week` : `One ${one} this week starts one`,
      help,
    ),
  ];
}

/** The pages the last activity cycles through: distance, pace or speed, climbing, then its records and kudos. */
export type LastPage = "distance" | "pace" | "climb" | "records" | "kudos";

export function lastPages(last: LastActivity | null): LastPage[] {
  if (last === null) return ["distance"];
  const pages: LastPage[] = ["distance"];
  if (pace(last) !== null) pages.push("pace");
  if (Math.round(last.elev_m) > 0) pages.push("climb");
  if ((last.pr_count ?? 0) > 0) pages.push("records");
  if ((last.kudos ?? 0) > 0) pages.push("kudos");
  return pages;
}

/**
 * A run's pace or a ride's speed, with its unit. The front shows a speed in whole km/h, to leave
 * room for the date; the back keeps the decimal.
 */
function pace(last: LastActivity, short = false): { value: string; unit: string } | null {
  if (!isRide(last.sport)) {
    const value = formatPace(last.pace_s_per_km);
    return value === null ? null : { value, unit: "/km" };
  }
  const value = formatSpeed(last.km, last.moving_s);
  if (value === null) return null;
  return { value: short ? String(Math.round(Number(value))) : value, unit: "km/h" };
}

function lastTitle(sport: string): string {
  if (isRide(sport)) return "LAST RIDE";
  return sport.endsWith("Run") ? "LAST RUN" : "LAST";
}

/** The back's way to say when: "today", "yesterday", "Wed 25 Nov". */
function backDay(day: number, today: number): string {
  if (day >= today) return "today";
  if (day === today - 1) return "yesterday";
  return longDate(day);
}

export function lastFrame({ summary, today, help = STATS_HELP }: StatsView, pageIndex: number): DisplayElement[] {
  const last = summary.last;
  if (last === null) {
    return [
      ...figure({ value: "--", unit: "" }, COLORS.dim, "LAST", ["NO ACTIVITY", "NONE YET"], COLORS.dim),
      ...back("LAST", "No activity yet", "It shows up here after your next one", help),
    ];
  }

  const pages = lastPages(last);
  const current = pageIndex % pages.length;
  const day = dayNumber(last.date);
  const when = day === null ? [] : relativeDay(day, today);
  const speed = pace(last);
  const shortSpeed = pace(last, true);
  const records = last.pr_count ?? 0;

  const figures = pages.map((each): Figure => {
    if (each === "pace" && shortSpeed !== null) return shortSpeed;
    if (each === "climb") return { value: formatElevation(last.elev_m), unit: "m" };
    if (each === "records") return { value: String(records), unit: records === 1 ? "PR" : "PRs" };
    if (each === "kudos") return { value: String(last.kudos ?? 0), unit: "kudos" };
    return { value: formatKm(last.km), unit: "km" };
  });
  // Records in green: worth seeing from across the room.
  const color = pages[current] === "records" ? COLORS.good : COLORS.last;

  const social = [records > 0 ? `${records} ${records === 1 ? "PR" : "PRs"}` : "", (last.kudos ?? 0) > 0 ? `${last.kudos} kudos` : ""].filter((part) => part !== "");
  const detail = [formatMoving(last.moving_s), `${formatElevation(last.elev_m)} m`, ...social, ...(day === null ? [] : [backDay(day, today)])].join(", ");

  return [
    ...figure(figures[current]!, color, "LAST", when, COLORS.dim, figures),
    ...pageDots(pages.length, current),
    ...back(lastTitle(last.sport), `${formatKm(last.km)} km${speed === null ? "" : ` at ${speed.value} ${speed.unit}`}`, detail, help),
  ];
}

/**
 * How Runna's kinds of workout read: on the front, from the longest wording to the shortest; on
 * the back, in words. A kind not listed is spelled from its name.
 */
const KINDS: Record<string, { front: string[]; back: string }> = {
  EASY_RUN: { front: ["EASY"], back: "Easy run" },
  LONG_RUN: { front: ["LONG"], back: "Long run" },
  INTERVALS: { front: ["INTERVALS", "INTVL"], back: "Intervals" },
  TEMPO: { front: ["TEMPO"], back: "Tempo" },
  TIME_TRIAL: { front: ["TIME TRIAL", "TRIAL"], back: "Time trial" },
  TAPER_INTERVALS: { front: ["TAPER"], back: "Taper intervals" },
  LEGS_AND_CORE: { front: ["STRENGTH", "GYM"], back: "Strength" },
  RACE: { front: ["RACE"], back: "Race" },
};

function kind(type: string): { front: string[]; back: string } {
  // Not `KINDS[type]`: a type named after an object's method ("toString") would find it.
  if (Object.prototype.hasOwnProperty.call(KINDS, type)) return KINDS[type]!;
  const words = type.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim().split(" ").filter((word) => word !== "");
  if (words.length === 0) return { front: ["WORKOUT"], back: "Workout" };
  const spelled = words.join(" ").toLowerCase();
  return { front: [words.join(" "), words[0]!, words[0]!.slice(0, 5)], back: spelled.charAt(0).toUpperCase() + spelled.slice(1) };
}

/** A plan's distance: Runna's are mostly whole kilometres, "7" reads better than "7.0". */
function planKm(km: number): string {
  const tenths = Math.round(Math.max(0, km) * 10) / 10;
  return Number.isInteger(tenths) ? String(tenths) : tenths.toFixed(1);
}

/** The workout's size: its distance, or for a workout without one (strength), its estimated time. */
function workoutFigure(workout: PlanWorkout): Figure {
  if (workout.km !== null && workout.km > 0) return { value: planKm(workout.km), unit: "km" };
  if (workout.duration_s !== null && workout.duration_s > 0) return formatHours(workout.duration_s);
  return { value: "--", unit: "" };
}

function workoutAmount(workout: PlanWorkout): string {
  if (workout.km !== null && workout.km > 0) return `${planKm(workout.km)} km`;
  if (workout.duration_s !== null && workout.duration_s > 0) return formatMoving(workout.duration_s);
  return "";
}

/**
 * The next workout of the training plan, in blue: NEXT, its distance (or its time, for a strength
 * session) big, and its day and kind ("THU EASY"). The plan's progress fills the bottom row.
 */
export function nextFrame({ summary, today, help = STATS_HELP }: StatsView): DisplayElement[] {
  const plan = summary.plan;
  if (plan === undefined || plan.next === null) return [];
  const next = plan.next;
  const day = dayNumber(next.date);
  const { front, back: words } = kind(next.type);
  // The day always, the kind when it fits, from its longest wording to its shortest.
  const when = day === null ? "" : aheadDay(day, today);
  const lines = when === "" ? front : [...front.map((wording) => `${when} ${wording}`), when];
  const amount = workoutAmount(next);
  const detail = [day === null ? "" : longDate(day), plan.week === null ? "" : `week ${plan.week.index} of ${plan.week.total}`].filter((part) => part !== "");
  return [
    ...figure(workoutFigure(next), COLORS.plan, "NEXT", lines, COLORS.dim),
    ...planProgress(plan),
    ...back("NEXT", amount === "" ? words : `${words}, ${amount}`, detail.join(", "), help),
  ];
}

/** The plan's race, in blue: the days left big, RACE, its distance; on the day, its distance and TODAY. */
export function raceFrame({ summary, today, help = STATS_HELP }: StatsView): DisplayElement[] {
  const plan = summary.plan;
  if (plan === undefined || plan.race === null) return [];
  const day = dayNumber(plan.race.date);
  // Counted from the race's date when it reads: a summary from yesterday still counts down right.
  const race = { ...plan.race, days: day === null ? plan.race.days : Math.max(0, day - today) };
  const km = race.km !== null && race.km > 0 ? planKm(race.km) : null;
  const shown: Figure = race.days > 0 ? { value: String(race.days), unit: race.days === 1 ? "day" : "days" } : km !== null ? { value: km, unit: "km" } : { value: "--", unit: "" };
  const lines = race.days > 0 ? (km === null ? [] : [`${km} KM`]) : ["TODAY"];
  const { done, total } = plan.progress;
  const detail = [day === null ? "" : longDate(day), km === null ? "" : `${km} km`, total > 0 ? `${done} of ${total} workouts done` : ""].filter((part) => part !== "");
  return [
    ...figure(shown, COLORS.plan, "RACE", lines, COLORS.dim),
    ...planProgress(plan),
    ...back("RACE", race.days > 0 ? `In ${race.days} ${race.days === 1 ? "day" : "days"}` : "Today", detail.join(", "), help),
  ];
}

/** The plan's workouts done, as a gauge along the bottom row. */
function planProgress(plan: Plan): DisplayElement[] {
  const { done, total } = plan.progress;
  return total > 0 ? gauge(done, total, COLORS.plan) : [];
}
