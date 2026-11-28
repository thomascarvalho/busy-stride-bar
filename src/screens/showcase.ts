// The demo's screens, in the order the wheel goes through them, and when each one next changes. Pure.

import type { DisplayElement } from "@shared/device";
import { DEMO_PAIR_CODE, demoRide, demoSummary } from "../demo.ts";
import { DEFAULT_GOALS, type Summary } from "../summary.ts";
import { pairingFrame, pairingPage } from "./pairing.ts";
import { lastFrame, lastPages, weekFrame, yearFrame } from "./stats.ts";

/** The last activity cycles through its pages at this pace. */
export const PAGE_MS = 3000;

export type ScreenKind = "week" | "year" | "last" | "pairing";

export interface Entry {
  kind: ScreenKind;
  /** Which demo athlete: the runner, or the same one on a bike. */
  ride: boolean;
}

export const SHOWCASE: readonly Entry[] = [
  { kind: "week", ride: false },
  { kind: "year", ride: false },
  { kind: "last", ride: false },
  { kind: "last", ride: true },
  { kind: "week", ride: true },
  { kind: "year", ride: true },
  { kind: "pairing", ride: false },
];

export interface Shown {
  elements: DisplayElement[];
  /** Milliseconds until the picture changes by itself; Infinity when it does not. */
  msUntilChange: number;
}

/** What `entry` shows `ms` after it came up, on `today`. */
export function showcaseFrame(entry: Entry, today: number, ms: number, address: string): Shown {
  const summary: Summary = entry.ride ? demoRide(today) : demoSummary(today);
  const view = { summary, goals: entry.ride ? { weeklyKm: 100, yearlyKm: 5000 } : DEFAULT_GOALS, today };

  if (entry.kind === "week") return { elements: weekFrame(view), msUntilChange: Infinity };
  if (entry.kind === "year") return { elements: yearFrame(view), msUntilChange: Infinity };
  if (entry.kind === "pairing") {
    const { page, msLeft } = pairingPage(ms, address);
    return { elements: pairingFrame(DEMO_PAIR_CODE, address, page), msUntilChange: msLeft };
  }

  const pages = lastPages(summary.last).length;
  const page = Math.floor(ms / PAGE_MS);
  return { elements: lastFrame(view, page), msUntilChange: pages < 2 ? Infinity : PAGE_MS - (ms % PAGE_MS) };
}
