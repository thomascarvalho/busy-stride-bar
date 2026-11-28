// The settings described by appmeta/settings.json. Pure: reading them from the device is main.ts's job.

import type { Sport } from "./api.ts";
import { dayNumber } from "./calendar.ts";

export type { Sport };

/** Must match "version" in appmeta/settings.json. */
export const SETTINGS_VERSION = 2;
export const SPORTS: readonly Sport[] = ["run", "ride", "all"];

export interface Settings {
  sport: Sport;
  weeklyGoalKm: number;
  yearlyGoalKm: number;
  raceName: string;
  /** The race's day, in days since 1970-01-01; null without a valid date. */
  raceDay: number | null;
  /** A chime when a new activity comes in. */
  sound: boolean;
  /** Go through the screens by themselves at startup. */
  autoRotate: boolean;
}

/** Mirrors the "default" of every field in appmeta/settings.json. */
export const DEFAULTS: Settings = {
  sport: "run",
  // No goal until the person sets one: a made-up goal means nothing to someone who runs 80 km a week.
  weeklyGoalKm: 0,
  yearlyGoalKm: 0,
  raceName: "",
  raceDay: null,
  sound: true,
  autoRotate: false,
};

/** The bounds of the integer fields, as in appmeta/settings.json. */
export const BOUNDS = { weekly_goal_km: { min: 0, max: 2000 }, yearly_goal_km: { min: 0, max: 50_000 } } as const;

function readInteger(value: unknown, bounds: { min: number; max: number }, fallback: number): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return fallback;
  return Math.min(bounds.max, Math.max(bounds.min, value));
}

const readBoolean = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : fallback);

/** Reads the stored values; anything missing or of the wrong type falls back to its default. */
export function readSettings(values: Record<string, unknown> | null | undefined): Settings {
  const stored = values ?? {};
  const sport = stored["sport"];
  const name = stored["race_name"];
  const date = stored["race_date"];
  return {
    sport: typeof sport === "string" && (SPORTS as readonly string[]).includes(sport) ? (sport as Sport) : DEFAULTS.sport,
    weeklyGoalKm: readInteger(stored["weekly_goal_km"], BOUNDS.weekly_goal_km, DEFAULTS.weeklyGoalKm),
    yearlyGoalKm: readInteger(stored["yearly_goal_km"], BOUNDS.yearly_goal_km, DEFAULTS.yearlyGoalKm),
    raceName: typeof name === "string" ? name.trim() : "",
    raceDay: typeof date === "string" ? dayNumber(date.trim()) : null,
    sound: readBoolean(stored["sound"], DEFAULTS.sound),
    autoRotate: readBoolean(stored["auto_rotate"], DEFAULTS.autoRotate),
  };
}
