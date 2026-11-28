// The countdown to a race. Pure.

import type { DisplayElement, TextElement } from "@shared/device";
import { measured } from "../fonts.ts";
import { plural } from "../format.ts";
import { back, bigLeft, COLORS, context, FRONT, label, SPACE, span, text, unitAfter } from "./common.ts";

export interface Race {
  name: string;
  /** In days since 1970-01-01. */
  day: number;
}

/** The race screen is there until the race is over: from the day after, it is gone. */
export function raceShown(race: Race | null, today: number): race is Race {
  return race !== null && race.day >= today;
}

/** A race name the `tiny` font can draw: capitals, accents dropped, measured characters only. */
export function raceText(name: string): string {
  const plain = typeof name.normalize === "function" ? name.normalize("NFD").replace(/[̀-ͯ]/g, "") : name;
  return [...plain.toUpperCase()]
    .filter((ch) => measured("tiny", ch))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

/** The name scrolls by itself, slowly enough to be read across the room. */
const SCROLL = { rate: 1200, startDelay: 1500, repeatDelay: 2000 };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function longDate(day: number): string {
  const date = new Date(day * 86_400_000);
  return `${DAYS[date.getUTCDay()]} ${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

export function raceFrame(race: Race, today: number, help: readonly string[]): DisplayElement[] {
  const left = race.day - today;
  const name = raceText(race.name);
  const title = race.name === "" ? "RACE" : race.name.slice(0, 40);

  if (left <= 0) {
    return [
      text("front", "big", "RACE DAY", "extra_large", COLORS.good, 36, 3, "top_mid"),
      ...back("RACE DAY", race.name === "" ? "Today's the day" : title, "Good luck!", help),
    ];
  }

  const big = bigLeft("big", String(left), COLORS.plain);
  const placed: TextElement[] = [big, unitAfter(big, "unit", left === 1 ? "day" : "days", COLORS.dim)];
  placed.push(...label("RACE", placed));

  if (name === "") {
    placed.push(...context(["TO GO"], COLORS.dim, placed));
  } else {
    // The name fits whole, or scrolls in the room left of the unit.
    const whole = context([name], COLORS.accent, placed);
    if (whole.length > 0) placed.push(...whole);
    else {
      const from = span(placed[1]!).to + SPACE + 1;
      placed.push({
        ...text("front", "context", name, "tiny", COLORS.accent, from, 12, "mid_left"),
        width: FRONT.right - from + 1,
        scroll_rate: SCROLL.rate,
        scroll_start_delay: SCROLL.startDelay,
        scroll_repeat_delay: SCROLL.repeatDelay,
      });
    }
  }

  return [...placed, ...back("RACE", `${plural(left, "day", "days")} to go`, `${race.name === "" ? "" : `${title}, `}${longDate(race.day)}`, help)];
}
