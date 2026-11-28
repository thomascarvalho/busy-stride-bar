// The three stats screens, week, year and last activity, for both displays. Pure.

import type { DisplayElement, TextElement } from "@shared/device";
import { dayNumber, yearProgress } from "../calendar.ts";
import { formatElevation, formatKm, formatMoving, formatPace, formatSpeed, plural, relativeDay } from "../format.ts";
import type { Sport } from "../settings.ts";
import { isRide, type Goals, type LastActivity, type Summary } from "../summary.ts";
import { back, bigLeft, box, COLORS, context, FRONT, gauge, label, STATS_HELP, unitAfter } from "./common.ts";

/** What every stats screen is drawn from. */
export interface StatsView {
  summary: Summary;
  goals: Goals;
  /** Today where the bar is, in days since 1970-01-01. */
  today: number;
  /** The back's two lines of help; the controls by default. */
  help?: readonly string[];
  /** Which activities the summary counts: the word for them. Running by default. */
  sport?: Sport;
}

const WORDS: Record<Sport, [string, string]> = { run: ["run", "runs"], ride: ["ride", "rides"], all: ["outing", "outings"] };

/**
 * How many activities, for the small line when there is no goal: "3 runs", "1 ride", "12 outings".
 * In lower case, narrower in `tiny`: "142 runs" fits next to "1235 km".
 */
export function countLine(count: number, sport: Sport = "run"): string {
  const [one, many] = WORDS[sport];
  return `${count} ${count === 1 ? one : many}`;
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
 * several pages, the label and the line are chosen to fit on every one of them, so they stay the
 * same while the figure changes.
 */
function figure(shown: Figure, color: string, name: string, lines: readonly string[], lineColor: string, pages: readonly Figure[] = [shown]): TextElement[] {
  const all = pages.map((page) => figureTexts(page, color));
  const placed = figureTexts(shown, color);

  const labelFont = (["bold", "tiny"] as const).find((font) => all.every((texts) => label(name, texts, [font]).length > 0));
  const named = labelFont === undefined ? [] : label(name, placed, [labelFont]);
  placed.push(...named);

  const line = lines.find((value) => all.every((texts) => context([value], lineColor, [...texts, ...named]).length > 0));
  if (line !== undefined) placed.push(...context([line], lineColor, placed));
  return placed;
}

export function weekFrame({ summary, goals, help = STATS_HELP, sport }: StatsView): DisplayElement[] {
  const { km, count, elev_m, moving_s } = summary.week;
  const goal = goals.weeklyKm;
  const reached = goal > 0 && km >= goal;
  const color = reached ? COLORS.good : COLORS.accent;
  const value = `${formatKm(km)} km${goal > 0 ? ` of ${goal} km` : ""}`;

  return [
    ...figure({ value: formatKm(km), unit: "km" }, COLORS.plain, "WEEK", goal > 0 ? [`OF ${goal}`] : [countLine(count, sport)], reached ? COLORS.good : COLORS.dim),
    ...(goal > 0 ? gauge(km, goal, color) : []),
    ...back("THIS WEEK", value, `${plural(count, "activity", "activities")}, ${formatMoving(moving_s)}, ${formatElevation(elev_m)} m`, help),
  ];
}

/** Where the athlete should be by the start of today to reach the year's goal on December 31st, and how far off they are. */
export function yearPace(km: number, goal: number, today: number): { expected: number; delta: number } {
  const { elapsed, length } = yearProgress(today);
  const expected = (goal * elapsed) / length;
  return { expected, delta: Math.round(km - expected) };
}

export function yearFrame({ summary, goals, today, help = STATS_HELP, sport }: StatsView): DisplayElement[] {
  const { km, count } = summary.ytd;
  const goal = goals.yearlyKm;
  if (goal <= 0) {
    return [
      ...figure({ value: formatKm(km), unit: "km" }, COLORS.plain, "YEAR", [countLine(count, sport)], COLORS.dim),
      ...back("THIS YEAR", `${formatKm(km)} km`, plural(count, "activity", "activities"), help),
    ];
  }

  const { expected, delta } = yearPace(km, goal, today);
  const ahead = delta >= 0;
  const off = `${ahead ? "+" : "-"}${Math.abs(delta)}`;
  const marker = Math.min(FRONT.width - 1, Math.max(0, Math.floor((FRONT.width * expected) / goal)));

  return [
    ...figure({ value: formatKm(km), unit: "km" }, COLORS.plain, "YEAR", [`${off} KM`, off], ahead ? COLORS.good : COLORS.accent),
    ...gauge(km, goal, km >= goal ? COLORS.good : COLORS.accent),
    box("front", "marker", COLORS.marker, marker, 15, 1, 1),
    ...back(
      "THIS YEAR",
      `${formatKm(km)} km of ${goal} km`,
      `${plural(count, "activity", "activities")}, ${Math.abs(delta)} km ${ahead ? "ahead" : "behind"}`,
      help,
    ),
  ];
}

/** The pages the last activity cycles through: distance, then pace or speed, then climbing. */
export type LastPage = "distance" | "pace" | "climb";

export function lastPages(last: LastActivity | null): LastPage[] {
  if (last === null) return ["distance"];
  const pages: LastPage[] = ["distance"];
  if (pace(last) !== null) pages.push("pace");
  if (Math.round(last.elev_m) > 0) pages.push("climb");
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
  const date = new Date(day * 86_400_000);
  const name = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][date.getUTCDay()];
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][date.getUTCMonth()];
  return `${name} ${date.getUTCDate()} ${month}`;
}

/** Small marks on the bottom row, one per page, the current one lit. */
function pageDots(count: number, current: number): DisplayElement[] {
  if (count < 2) return [];
  return Array.from({ length: count }, (_, i) => box("front", `dot${i}`, i === current ? COLORS.plain : COLORS.track, FRONT.left + i * 3, 15, 2, 1));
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

  const figures = pages.map((each): Figure => {
    if (each === "pace" && shortSpeed !== null) return shortSpeed;
    if (each === "climb") return { value: formatElevation(last.elev_m), unit: "m" };
    return { value: formatKm(last.km), unit: "km" };
  });

  const detail = [formatMoving(last.moving_s), `${formatElevation(last.elev_m)} m`, ...(day === null ? [] : [backDay(day, today)])].join(", ");

  return [
    ...figure(figures[current]!, COLORS.plain, "LAST", when, COLORS.dim, figures),
    ...pageDots(pages.length, current),
    ...back(lastTitle(last.sport), `${formatKm(last.km)} km${speed === null ? "" : ` at ${speed.value} ${speed.unit}`}`, detail, help),
  ];
}
