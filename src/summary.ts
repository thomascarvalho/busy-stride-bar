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
