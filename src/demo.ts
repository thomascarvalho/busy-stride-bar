// What the app shows in demo mode (BASE_URL = "demo"): a realistic, fixed summary. Pure.

import { dateOf } from "./calendar.ts";
import type { Fetch, HttpResponse } from "./api.ts";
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

/** How long the demo's pairing takes to go through, as if someone typed the code on their phone. */
export const DEMO_LINK_MS = 10_000;

/** A device token as the backend makes them: 43 base64url characters. */
const DEMO_TOKEN = "demo_device_token_0000000000000000000000000";

const reply = (status: number, body?: unknown): HttpResponse => ({
  status,
  text: () => Promise.resolve(body === undefined ? "" : JSON.stringify(body)),
});

/**
 * A backend that keeps the API contract, for demo mode: POST /pair hands out K7F29Q, the status
 * turns "linked" 10 s later, and the summary is `demoSummary`. The demo's token stays valid
 * across launches, like a real one.
 */
export function demoBackend(now: () => number, today: () => number): Fetch {
  let pairedAt: number | null = null;

  return (url, init) => {
    const path = url.replace(/^demo/, "");
    const bearer = init.headers.Authorization;
    const known = bearer === `Bearer ${DEMO_TOKEN}`;

    if (init.method === "POST" && path === "/pair") {
      pairedAt = now();
      return Promise.resolve(reply(200, { pair_code: DEMO_PAIR_CODE, device_token: DEMO_TOKEN, expires_in: 600, poll_interval: 5 }));
    }
    if (!known) return Promise.resolve(reply(401, { error: "unauthorized" }));
    if (path === "/pair/status") {
      const linked = pairedAt !== null && now() - pairedAt >= DEMO_LINK_MS;
      return Promise.resolve(reply(200, linked ? { status: "linked", firstname: "Alex" } : { status: "pending" }));
    }
    if (path.startsWith("/bar/summary")) return Promise.resolve(reply(200, path.endsWith("=ride") ? demoRide(today()) : demoSummary(today())));
    if (init.method === "DELETE" && path === "/bar/device") {
      pairedAt = null;
      return Promise.resolve(reply(204));
    }
    return Promise.resolve(reply(404, { error: "not_found" }));
  };
}
