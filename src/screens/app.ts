// What both displays show for a state of the machine, and when that picture next changes. Pure.

import type { DisplayElement } from "@shared/device";
import { STATS, type State } from "../machine.ts";
import type { Goals } from "../summary.ts";
import { box, COLORS, FRONT } from "./common.ts";
import { helloFrame, offlineFrame, waitingFrame } from "./messages.ts";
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
  /** Minutes east of UTC where the bar is, for the time of the last update. */
  offsetMinutes: number;
  /** What the pairing screen tells people to open. */
  address: string;
  goals: Goals;
}

const pad = (n: number) => String(n).padStart(2, "0");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** When the stats on screen are from, in local time: "Updated 10:42", or the date if not today. */
export function updatedLine(at: number, now: number, offsetMinutes: number): string {
  const local = new Date(at + offsetMinutes * 60_000);
  const today = new Date(now + offsetMinutes * 60_000);
  if (local.toISOString().slice(0, 10) === today.toISOString().slice(0, 10)) {
    return `Updated ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
  }
  return `Updated ${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]}`;
}

/** The back's line on how fresh the stats are. */
export function statusLine(state: State, now: number, offsetMinutes: number): string {
  if (state.pending === "summary") return "Updating...";
  if (state.failures > 0) return "No reply from the server, retrying";
  const at = state.summaryAt > 0 ? state.summaryAt : Date.parse(state.summary?.updated_at ?? "");
  return Number.isFinite(at) ? updatedLine(at, now, offsetMinutes) : "";
}

/**
 * A mark in the top right corner of the stats, on the row no text uses: white while the summary
 * is being fetched, orange once a fetch failed and the stats may be stale.
 */
function indicator(state: State): DisplayElement[] {
  if (state.pending === "summary") return [box("front", "status", COLORS.plain, FRONT.width - 2, 0, 2, 1)];
  if (state.failures > 0) return [box("front", "status", COLORS.accent, FRONT.width - 2, 0, 2, 1)];
  return [];
}

const still = (elements: DisplayElement[]): Shown => ({ elements, msUntilChange: Infinity });

export function frame(state: State, { now, today, offsetMinutes, address, goals }: Context): Shown {
  if (state.offline) return still(offlineFrame());
  if (state.view === "hello") return still(helloFrame(state.firstname));

  if (state.view === "pairing") {
    const pairing = state.pairing;
    if (pairing === null) return retrying("pairing", state, now);
    const { page, msLeft } = pairingPage(now - pairing.since, address);
    return { elements: pairingFrame(pairing.code, address, page), msUntilChange: msLeft };
  }

  if (state.view === "loading" || state.summary === null) return retrying("loading", state, now);

  const status = statusLine(state, now, offsetMinutes);
  const help = ["Wheel: next   OK: refresh   Back: quit", ...(status === "" ? [] : [status])];
  const view = { summary: state.summary, goals, today, help };
  const screen = STATS[state.index]!;
  if (screen === "week") return still([...weekFrame(view), ...indicator(state)]);
  if (screen === "year") return still([...yearFrame(view), ...indicator(state)]);

  const ms = now - state.shownAt;
  const pages = lastPages(state.summary.last).length;
  return {
    elements: [...lastFrame(view, Math.floor(ms / PAGE_MS)), ...indicator(state)],
    msUntilChange: pages < 2 ? Infinity : PAGE_MS - (ms % PAGE_MS),
  };
}

/** Waiting, and after a failure the seconds before the next try, counted down. */
function retrying(what: "loading" | "pairing", state: State, now: number): Shown {
  const left = state.dueAt - now;
  const elements = waitingFrame(what, state.failures, left);
  if (state.failures === 0 || state.pending !== null || left <= 0) return still(elements);
  // The back counts down in whole seconds.
  return { elements, msUntilChange: left % 1000 === 0 ? 1000 : left % 1000 };
}
