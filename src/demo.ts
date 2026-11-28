// What the app shows in demo mode (BASE_URL = "demo"): a realistic, fixed summary. Pure.

import { dateOf } from "./calendar.ts";
import type { Summary } from "./summary.ts";

/** A runner's week and year, with a 10.2 km run yesterday. */
export function demoSummary(today: number): Summary {
  return {
    v: 1,
    updated_at: `${dateOf(today)}T07:00:00Z`,
    week: { km: 23.4, count: 3, elev_m: 210, moving_s: 8040 },
    ytd: { km: 1234.5, count: 142 },
    last: { id: "12345678901", sport: "Run", km: 10.2, moving_s: 3120, pace_s_per_km: 306, elev_m: 85, date: dateOf(today - 1) },
  };
}

/** The same athlete on a bike. */
export function demoRide(today: number): Summary {
  return {
    v: 1,
    updated_at: `${dateOf(today)}T07:00:00Z`,
    week: { km: 112.6, count: 2, elev_m: 1340, moving_s: 15_120 },
    ytd: { km: 4210.2, count: 96 },
    last: { id: "12345678902", sport: "Ride", km: 64.3, moving_s: 8160, pace_s_per_km: 127, elev_m: 820, date: dateOf(today) },
  };
}

/** The pairing code the demo shows. */
export const DEMO_PAIR_CODE = "K7F29Q";
