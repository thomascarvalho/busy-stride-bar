// The summary the backend serves on GET /bar/summary, as the app keeps it.

export interface Summary {
  v: 1;
  updated_at: string;
  week: { km: number; count: number; elev_m: number; moving_s: number };
  ytd: { km: number; count: number };
  /** Null until the athlete has an activity of the chosen sport. */
  last: LastActivity | null;
}

export interface LastActivity {
  id: string;
  /** Strava's sport type: "Run", "TrailRun", "Ride", "GravelRide"... */
  sport: string;
  km: number;
  moving_s: number;
  /** Null when the distance is 0. */
  pace_s_per_km: number | null;
  elev_m: number;
  /** The activity's local date, YYYY-MM-DD. */
  date: string;
}

const RIDES = ["Ride", "GravelRide", "MountainBikeRide", "VirtualRide", "EBikeRide"];

/** Rides are told by their speed, everything else by its pace. */
export function isRide(sport: string): boolean {
  return RIDES.includes(sport);
}

/** The settings the screens need. Fixed until the settings are read (step 4). */
export interface Goals {
  weeklyKm: number;
  yearlyKm: number;
}

export const DEFAULT_GOALS: Goals = { weeklyKm: 30, yearlyKm: 1500 };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * A summary from the backend or from storage, keeping only the fields the screens use. Null when
 * a field the app needs is missing or of the wrong type.
 */
export function readSummary(raw: unknown): Summary | null {
  if (!isObject(raw) || raw.v !== 1) return null;
  const { week, ytd, last } = raw;
  if (!isObject(week) || !isNumber(week.km) || !isNumber(week.count) || !isNumber(week.elev_m) || !isNumber(week.moving_s)) return null;
  if (!isObject(ytd) || !isNumber(ytd.km) || !isNumber(ytd.count)) return null;

  let activity: LastActivity | null = null;
  if (last !== null && last !== undefined) {
    if (!isObject(last) || typeof last.id !== "string" || typeof last.sport !== "string" || typeof last.date !== "string") return null;
    if (!isNumber(last.km) || !isNumber(last.moving_s) || !isNumber(last.elev_m)) return null;
    const pace = isNumber(last.pace_s_per_km) ? last.pace_s_per_km : null;
    activity = { id: last.id, sport: last.sport, km: last.km, moving_s: last.moving_s, pace_s_per_km: pace, elev_m: last.elev_m, date: last.date };
  }

  return {
    v: 1,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : "",
    week: { km: week.km, count: week.count, elev_m: week.elev_m, moving_s: week.moving_s },
    ytd: { km: ytd.km, count: ytd.count },
    last: activity,
  };
}
