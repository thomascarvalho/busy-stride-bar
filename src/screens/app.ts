// What both displays show for a state of the machine, and when that picture next changes. Pure.

import type { DisplayElement } from "@shared/device";
import { STATS, type State, type StatsScreen } from "../machine.ts";
import type { Sport } from "../settings.ts";
import type { Goals, Summary } from "../summary.ts";
import { box, COLORS, FRONT } from "./common.ts";
import { confirmFrame, helloFrame, offlineFrame, unlinkingFrame, waitingFrame } from "./messages.ts";
import { pairingFrame, pairingPage } from "./pairing.ts";
import { lastFrame, lastPages, monthFrame, monthPages, planFrame, planPages, streakFrame, trendFrame, weekFrame, yearFrame, yearPages } from "./stats.ts";

/** The month, the year and the last activity cycle through their pages at this pace: long enough to read each one. */
export const PAGE_MS = 5000;

export interface Shown {
  elements: DisplayElement[];
  /** Milliseconds until the picture changes by itself; Infinity when it does not. */
  msUntilChange: number;
  /** While rotating, milliseconds until the next screen is due; Infinity otherwise. */
  msUntilRotate: number;
}

/** Each screen stays this long while rotating; one with pages, long enough for all of them. */
export const ROTATE_MS = 15_000;

export interface Context {
  now: number;
  /** Today where the bar is, in days since 1970-01-01. */
  today: number;
  /** Minutes east of UTC where the bar is, for the time of the last update. */
  offsetMinutes: number;
  /** What the pairing screen tells people to open. */
  address: string;
  goals: Goals;
  /** The sport of the settings: what the activities are called. */
  sport?: Sport;
}

/**
 * Whether the summary has the data a screen needs: one from before the 12 weeks, the month or the
 * streak lacks them; the plan's screen needs a Runna plan with a workout or a race still ahead.
 */
export function hasData(screen: StatsScreen, summary: Summary): boolean {
  if (screen === "plan") return summary.plan !== undefined && planPages(summary.plan).length > 0;
  if (screen === "weeks") return summary.weeks !== undefined;
  if (screen === "month") return summary.month !== undefined;
  if (screen === "streak") return summary.streak !== undefined;
  return true;
}

/**
 * The screen `index` points at: the index runs without bound, in both directions, over every
 * screen; one without data gives way to the next that has some.
 */
export function screenAt(index: number, summary: Summary): StatsScreen {
  const start = ((index % STATS.length) + STATS.length) % STATS.length;
  for (let i = 0; i < STATS.length; i++) {
    const screen = STATS[(start + i) % STATS.length]!;
    if (hasData(screen, summary)) return screen;
  }
  return "week";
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

const still = (elements: DisplayElement[]): Shown => ({ elements, msUntilChange: Infinity, msUntilRotate: Infinity });

export function frame(state: State, { now, today, offsetMinutes, address, goals, sport }: Context): Shown {
  if (state.offline) return still(offlineFrame());
  if (state.view === "confirm") return still(confirmFrame(state.unlinkFailed));
  if (state.view === "unlinking") return still(unlinkingFrame());
  if (state.view === "hello") return still(helloFrame(state.firstname));

  if (state.view === "pairing") {
    const pairing = state.pairing;
    if (pairing === null) return retrying("pairing", state, now);
    const { page, msLeft } = pairingPage(now - pairing.since, address);
    return { elements: pairingFrame(pairing.code, address, page), msUntilChange: msLeft, msUntilRotate: Infinity };
  }

  if (state.view === "loading" || state.summary === null) return retrying("loading", state, now);

  const status = statusLine(state, now, offsetMinutes);
  const help = ["Wheel: next   OK: refresh   Back: quit", `Button: auto ${state.rotate ? "(on)" : "(off)"}   Hold OK: unlink`, status];
  const view = { summary: state.summary, goals, today, help, sport };
  const screen = screenAt(state.index, state.summary);
  const ms = now - state.shownAt;
  const rotateIn = (stay: number) => (state.rotate ? Math.max(0, stay - ms) : Infinity);
  const still_ = (elements: DisplayElement[]): Shown => ({ elements: [...elements, ...indicator(state)], msUntilChange: Infinity, msUntilRotate: rotateIn(ROTATE_MS) });
  /** A screen with pages: the next one every 5 s, and while rotating, time for all of them. */
  const paged = (pages: number, draw: (page: number) => DisplayElement[]): Shown => ({
    elements: [...draw(Math.floor(ms / PAGE_MS)), ...indicator(state)],
    msUntilChange: pages < 2 ? Infinity : PAGE_MS - (ms % PAGE_MS),
    msUntilRotate: rotateIn(Math.max(ROTATE_MS, pages * PAGE_MS)),
  });

  if (screen === "week") return still_(weekFrame(view));
  if (screen === "plan") return paged(planPages(state.summary.plan).length, (page) => planFrame(view, page));
  if (screen === "weeks") return still_(trendFrame(view));
  if (screen === "month") return paged(monthPages(state.summary).length, (page) => monthFrame(view, page));
  if (screen === "streak") return still_(streakFrame(view));
  if (screen === "year") return paged(yearPages(state.summary).length, (page) => yearFrame(view, page));
  return paged(lastPages(state.summary.last).length, (page) => lastFrame(view, page));
}

/** Waiting, and after a failure the seconds before the next try, counted down. */
function retrying(what: "loading" | "pairing", state: State, now: number): Shown {
  const left = state.dueAt - now;
  const elements = waitingFrame(what, state.failures, left);
  if (state.failures === 0 || state.pending !== null || left <= 0) return still(elements);
  // The back counts down in whole seconds.
  return { elements, msUntilChange: left % 1000 === 0 ? 1000 : left % 1000, msUntilRotate: Infinity };
}
