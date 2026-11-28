// The app's state machine: pairing, the hello, loading and showing the stats. Pure: events and
// timestamps in, the new state and what to do out. One request at a time, always.

import type { Call, Reply } from "./api.ts";
import type { Stored } from "./storage.ts";
import type { Summary } from "./summary.ts";

/** The hello after pairing stays this long. */
export const HELLO_MS = 2000;
/** The summary is fetched again this long after the last one came in. */
export const REFRESH_MS = 10 * 60_000;

export type View = "loading" | "pairing" | "hello" | "stats";

/** The pairing under way: the code on screen and the token it will make valid. */
export interface Pairing {
  code: string;
  token: string;
  since: number;
  expiresAt: number;
  pollMs: number;
}

export interface State {
  view: View;
  /** When `view` came up: the pages of a screen turn from there. */
  shownAt: number;
  /** The device token, once the bar is linked to an account. */
  token: string | null;
  pairing: Pairing | null;
  firstname: string;
  helloUntil: number;
  summary: Summary | null;
  lastActivityId: string | null;
  /** The request on its way, if any: never more than one. */
  pending: Call | null;
  /** When the next request is due. */
  dueAt: number;
  /** Failed requests in a row, for the backoff. */
  failures: number;
  /** Which stats screen is up. */
  index: number;
}

export type Event = { type: "tick" } | { type: "reply"; call: Call; reply: Reply } | { type: "wheel"; step: 1 | -1 };

export interface Step {
  state: State;
  /** The request to send now, if any. */
  send: Call | null;
  /** What to store, when it changed. */
  save: Stored | null;
}

/** The stats screens the wheel goes through. */
export const STATS = ["week", "year", "last"] as const;
export type StatsScreen = (typeof STATS)[number];

/** Waits after failures in a row: 5 s, 10 s, 20 s... up to `max`. */
export function backoff(failures: number, first: number, max: number): number {
  return Math.min(max, first * 2 ** Math.max(0, failures - 1));
}

const PAIR_RETRY = { first: 5000, max: 60_000 };
const SUMMARY_RETRY = { first: 15_000, max: 5 * 60_000 };

export function stored(state: State): Stored {
  return { device_token: state.token, last_activity_id: state.lastActivityId, last_summary: state.token === null ? null : state.summary };
}

/** The state at launch, from what was stored: the last stats at once if there are some. */
export function boot(saved: Stored, now: number): State {
  const token = saved.device_token;
  return {
    view: token === null ? "pairing" : saved.last_summary === null ? "loading" : "stats",
    shownAt: now,
    token,
    pairing: null,
    firstname: "",
    helloUntil: 0,
    summary: token === null ? null : saved.last_summary,
    lastActivityId: saved.last_activity_id,
    pending: null,
    dueAt: now,
    failures: 0,
    index: 0,
  };
}

/** The request the state calls for next: the summary once linked, else the pairing's status, else a new code. */
export function wanted(state: State): Call {
  if (state.token !== null) return "summary";
  return state.pairing === null ? "pair" : "status";
}

/** When the machine next needs a tick, whatever the screen shows. */
export function wakeAt(state: State): number {
  let at = state.pending === null ? state.dueAt : Infinity;
  if (state.view === "hello") at = Math.min(at, state.helloUntil);
  if (state.pairing !== null) at = Math.min(at, state.pairing.expiresAt);
  return at;
}

function show(state: State, view: View, now: number): State {
  return view === state.view ? state : { ...state, view, shownAt: now };
}

/** Back to a new pairing, with nothing kept from the account the bar was linked to. */
function unlink(state: State, now: number): State {
  return show({ ...state, token: null, summary: null, lastActivityId: null, pairing: null, dueAt: now, failures: 0, index: 0 }, "pairing", now);
}

function onReply(state: State, call: Call, reply: Reply, now: number): { state: State; save: boolean } {
  if (reply.type === "unauthorized" || reply.type === "not_linked") {
    // During a pairing, the code's token is unknown or not linked yet: a new code. Once linked,
    // the account was unlinked from the backend: everything goes.
    if (call === "summary") return { state: unlink(state, now), save: true };
    return { state: { ...state, pairing: null, dueAt: now, failures: 0 }, save: false };
  }

  if (call === "pair") {
    if (reply.type !== "pair_code") {
      const failures = state.failures + 1;
      return { state: { ...state, failures, dueAt: now + backoff(failures, PAIR_RETRY.first, PAIR_RETRY.max) }, save: false };
    }
    const pairing = { code: reply.code, token: reply.token, since: now, expiresAt: now + reply.expiresInMs, pollMs: reply.pollMs };
    return { state: show({ ...state, pairing, failures: 0, dueAt: now + reply.pollMs }, "pairing", now), save: false };
  }

  if (call === "status") {
    const pairing = state.pairing;
    if (pairing === null) return { state: { ...state, dueAt: now }, save: false };
    if (reply.type === "linked") {
      const linked = { ...state, token: pairing.token, pairing: null, firstname: reply.firstname, helloUntil: now + HELLO_MS, failures: 0, dueAt: now };
      return { state: show(linked, "hello", now), save: true };
    }
    if (reply.type === "expired") return { state: { ...state, pairing: null, dueAt: now, failures: 0 }, save: false };
    // Pending, or a failure: the code stays on screen and the status is asked again.
    return { state: { ...state, failures: reply.type === "pending" ? 0 : state.failures + 1, dueAt: now + pairing.pollMs }, save: false };
  }

  if (reply.type === "summary") {
    const next = { ...state, summary: reply.summary, failures: 0, dueAt: now + REFRESH_MS };
    return { state: state.view === "loading" ? show(next, "stats", now) : next, save: true };
  }
  const failures = state.failures + 1;
  return { state: { ...state, failures, dueAt: now + backoff(failures, SUMMARY_RETRY.first, SUMMARY_RETRY.max) }, save: false };
}

/** Moves the clock on: the hello ends, a code expires, a request falls due. */
function onTime(state: State, now: number): State {
  let next = state;
  if (next.view === "hello" && now >= next.helloUntil) next = show(next, next.summary === null ? "loading" : "stats", now);
  if (next.pairing !== null && now >= next.pairing.expiresAt && next.pending === null) next = { ...next, pairing: null, dueAt: now };
  return next;
}

export function step(state: State, event: Event, now: number): Step {
  let next = state;
  let save = false;

  if (event.type === "reply") {
    // Only the answer to the request on its way counts.
    if (state.pending !== event.call) return { state, send: null, save: null };
    const result = onReply({ ...state, pending: null }, event.call, event.reply, now);
    next = result.state;
    save = result.save;
  } else if (event.type === "wheel") {
    if (state.view !== "stats") return { state, send: null, save: null };
    next = { ...state, index: (state.index + event.step + STATS.length) % STATS.length, shownAt: now };
  }

  next = onTime(next, now);

  let send: Call | null = null;
  if (next.pending === null && now >= next.dueAt) {
    send = wanted(next);
    next = { ...next, pending: send };
  }
  return { state: next, send, save: save ? stored(next) : null };
}
