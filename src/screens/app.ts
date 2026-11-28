// What both displays show for a state of the machine, and when that picture next changes. Pure.

import type { DisplayElement } from "@shared/device";
import { STATS, type State } from "../machine.ts";
import type { Goals } from "../summary.ts";
import { helloFrame, waitingFrame } from "./messages.ts";
import { pairingFrame, pairingPage } from "./pairing.ts";
import { lastFrame, lastPages, weekFrame, yearFrame } from "./stats.ts";

/** The last activity cycles through its pages at this pace. */
export const PAGE_MS = 3000;

export interface Shown {
  elements: DisplayElement[];
  /** Milliseconds until the picture changes by itself; Infinity when it does not. */
  msUntilChange: number;
}

export interface Context {
  now: number;
  /** Today where the bar is, in days since 1970-01-01. */
  today: number;
  /** What the pairing screen tells people to open. */
  address: string;
  goals: Goals;
}

const still = (elements: DisplayElement[]): Shown => ({ elements, msUntilChange: Infinity });

export function frame(state: State, { now, today, address, goals }: Context): Shown {
  if (state.view === "hello") return still(helloFrame(state.firstname));

  if (state.view === "pairing") {
    const pairing = state.pairing;
    if (pairing === null) return retrying("pairing", state, now);
    const { page, msLeft } = pairingPage(now - pairing.since, address);
    return { elements: pairingFrame(pairing.code, address, page), msUntilChange: msLeft };
  }

  if (state.view === "loading" || state.summary === null) return retrying("loading", state, now);

  const view = { summary: state.summary, goals, today };
  const screen = STATS[state.index]!;
  if (screen === "week") return still(weekFrame(view));
  if (screen === "year") return still(yearFrame(view));

  const ms = now - state.shownAt;
  const pages = lastPages(state.summary.last).length;
  return { elements: lastFrame(view, Math.floor(ms / PAGE_MS)), msUntilChange: pages < 2 ? Infinity : PAGE_MS - (ms % PAGE_MS) };
}

/** Waiting, and after a failure the seconds before the next try, counted down. */
function retrying(what: "loading" | "pairing", state: State, now: number): Shown {
  const left = state.dueAt - now;
  const elements = waitingFrame(what, state.failures, left);
  if (state.failures === 0 || state.pending !== null || left <= 0) return still(elements);
  // The back counts down in whole seconds.
  return { elements, msUntilChange: left % 1000 === 0 ? 1000 : left % 1000 };
}
