// What the app shows in demo mode (BASE_URL = "demo"): a realistic, fixed summary. Pure.

import { dateOf, weekday } from "./calendar.ts";
import type { Fetch, HttpResponse } from "./api.ts";
import type { Summary } from "./summary.ts";

/** The last 11 complete weeks of the demo athlete, oldest first: one without a run, then eight in a row. */
const PAST_WEEKS = { run: [28.1, 31.4, 0, 22.5, 35.2, 30.8, 41.0, 26.3, 33.9, 38.6, 29.4], ride: [120, 95.5, 0, 140.2, 88.4, 132.9, 160.3, 101.7, 118.8, 154.1, 126.6] };

/**
 * A week that agrees with its days: the activities `runs` days ago that fall in this week (Monday
 * first), the streak counted from the weeks the way the backend counts it.
 */
function demo(today: number, kind: "run" | "ride", runs: { daysAgo: number; km: number }[]): Pick<Summary, "week" | "days" | "weeks" | "streak"> {
  const todayIndex = weekday(today);
  const days = [0, 0, 0, 0, 0, 0, 0];
  let count = 0;
  for (const { daysAgo, km } of runs) {
    const index = todayIndex - daysAgo;
    if (index < 0) continue;
    days[index] = (days[index] ?? 0) + km;
    count++;
  }
  const km = Math.round(days.reduce((a, b) => a + b, 0) * 10) / 10;
  const weeks = [...PAST_WEEKS[kind], km];
  let streak = 0;
  for (let i = km > 0 ? weeks.length - 1 : weeks.length - 2; i >= 0 && (weeks[i] ?? 0) > 0; i--) streak++;
  const ratio = kind === "run" ? { elev: 9, moving: 330 } : { elev: 12, moving: 127 };
  return {
    week: { km, count, elev_m: Math.round(km * ratio.elev), moving_s: Math.round(km * ratio.moving) },
    days,
    weeks,
    streak: { weeks: streak, more: false },
  };
}

const yearOf = (today: number) => new Date(today * 86_400_000).getUTCFullYear();

/** The month so far: a run every two or three days up to today, the total and count agreeing with the days. */
function demoMonth(today: number, kind: "run" | "ride"): Pick<Summary, "month" | "month_days" | "months"> {
  const date = new Date(today * 86_400_000);
  const length = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const pattern = kind === "run" ? [8, 0, 5.2, 0, 0, 10.2, 0] : [48.3, 0, 0, 64.3, 0, 0, 0];
  const month_days = Array.from({ length }, (_, i) => (i < date.getUTCDate() ? (pattern[i % pattern.length] ?? 0) : 0));
  const km = Math.round(month_days.reduce((a, b) => a + b, 0) * 10) / 10;
  const past = kind === "run" ? [96, 104, 121, 133, 118, 142, 87, 110, 125, 131, 128, 0] : [310, 280, 420, 512, 610, 702, 655, 590, 470, 380, 330, 0];
  const months = past.map((value, i) => (i < date.getUTCMonth() ? value : i === date.getUTCMonth() ? km : 0));
  const ratio = kind === "run" ? { elev: 9, moving: 330 } : { elev: 12, moving: 127 };
  const month = { km, count: month_days.filter((d) => d > 0).length, elev_m: Math.round(km * ratio.elev), moving_s: Math.round(km * ratio.moving) };
  return { month, month_days, months };
}

/** The demo runner's Runna plan: an easy 7 km the day after tomorrow, a half marathon in 45 days. */
function demoPlan(today: number): NonNullable<Summary["plan"]> {
  return {
    next: { date: dateOf(today + 2), week: 9, type: "EASY_RUN", km: 7, duration_s: 2700 },
    race: { date: dateOf(today + 45), km: 21.1, days: 45 },
    week: { index: 9, total: 16 },
    progress: { done: 30, total: 70 },
  };
}

/** A runner's week, 12 weeks, month and year, with a 10.2 km run yesterday that set two PRs, and a training plan. */
export function demoSummary(today: number): Summary {
  return {
    v: 1,
    updated_at: `${dateOf(today)}T07:00:00Z`,
    ...demo(today, "run", [
      { daysAgo: 1, km: 10.2 },
      { daysAgo: 3, km: 5.2 },
      { daysAgo: 5, km: 8.0 },
    ]),
    ...demoMonth(today, "run"),
    ytd: { km: 1234.5, count: 142, elev_m: 8450, moving_s: 412_800, longest_km: 42.2, longest_date: `${yearOf(today)}-04-12` },
    last: {
      id: "12345678901",
      sport: "Run",
      km: 10.2,
      moving_s: 3120,
      pace_s_per_km: 306,
      elev_m: 85,
      date: dateOf(today - 1),
      pr_count: 2,
      achievements: 5,
      kudos: 14,
    },
    plan: demoPlan(today),
  };
}

/** The same athlete on a bike, with a ride today. */
export function demoRide(today: number): Summary {
  return {
    v: 1,
    updated_at: `${dateOf(today)}T07:00:00Z`,
    ...demo(today, "ride", [
      { daysAgo: 0, km: 64.3 },
      { daysAgo: 2, km: 48.3 },
    ]),
    ...demoMonth(today, "ride"),
    ytd: { km: 4210.2, count: 96, elev_m: 38_210, moving_s: 534_600, longest_km: 162.4, longest_date: `${yearOf(today)}-06-21` },
    last: {
      id: "12345678902",
      sport: "Ride",
      km: 64.3,
      moving_s: 8160,
      pace_s_per_km: 127,
      elev_m: 820,
      date: dateOf(today),
      pr_count: 0,
      achievements: 1,
      kudos: 6,
    },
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
