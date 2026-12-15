// The app's state machine: pairing, the hello, loading and showing the stats, being offline.
// Pure: events and timestamps in, the new state and what to do out. One request at a time, always.

import type { Call, Reply } from "./api.ts";
import type { Stored } from "./storage.ts";
import type { Summary } from "./summary.ts";

/** The hello after pairing stays this long. */
export const HELLO_MS = 2000;
/** The summary is fetched again this long after the last one came in. */
export const REFRESH_MS = 10 * 60_000;
/** While the Wi-Fi is down, it is checked again this often: a question to the bar itself, cheap. */
export const WIFI_MS = 5000;
/** While the Wi-Fi is connecting (the bar just woke up), it is checked again this often. */
export const CONNECTING_MS = 2000;
/** A Wi-Fi still connecting after this long says NO WI-FI. */
export const WIFI_GRACE_MS = 20_000;

/** The bar's Wi-Fi: up, coming up, down, or null when the bar could not tell. */
export type Wifi = "up" | "connecting" | "down" | null;

/** `confirm` asks before unlinking the bar, `unlinking` waits for the backend to do it. */
export type View = "loading" | "pairing" | "hello" | "stats" | "confirm" | "unlinking";

/** A request to the backend, or to the bar itself for the state of its Wi-Fi. */
export type Request = Call | "wifi";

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
  /** When the summary on screen came in; 0 for one read from storage. */
  summaryAt: number;
  /** The newest activity the bar knows of: a summary whose last activity differs announces it. */
  lastActivityId: string | null;
  /** The request on its way, if any: never more than one. */
  pending: Request | null;
  /** When the next request to the backend is due. */
  dueAt: number;
  /** Failed requests to the backend in a row, for the backoff. */
  failures: number;
  /**
   * When to ask the bar about its Wi-Fi, if a request went unanswered or the Wi-Fi is not up. No
   * request to the backend while it is set: the Wi-Fi is asked first.
   */
  wifiAt: number | null;
  /** Since when the Wi-Fi has not been up, as the bar last said, for the grace while it connects. */
  wifiLostAt: number | null;
  /** The Wi-Fi is down, or connecting for too long: NO WI-FI, and no request to the backend until it is back. */
  offline: boolean;
  /**
   * Which stats screen is up, counted without bound over `STATS`, in both directions; a screen
   * the summary has no data for gives way to the next one (`screenAt()` in screens/app.ts).
   */
  index: number;
  /** The screens go by themselves. */
  rotate: boolean;
  /** The last unlinking did not go through. */
  unlinkFailed: boolean;
}

export type Event =
  | { type: "tick" }
  | { type: "reply"; call: Call; reply: Reply }
  | { type: "wifi"; wifi: Wifi }
  | { type: "wheel"; step: 1 | -1 }
  /** OK: fetch the summary now; on the confirmation, cancel. */
  | { type: "refresh" }
  /** OK held: ask to unlink the bar. */
  | { type: "unlink" }
  /** The big button: auto rotation on or off; on the confirmation, unlink. */
  | { type: "start" }
  /** Time for the next screen, while rotating. */
  | { type: "rotate" };

export interface Step {
  state: State;
  /** The request to send now, if any. */
  send: Request | null;
  /** What to store, when it changed. */
  save: Stored | null;
}

/**
 * The stats screens the wheel goes through. One whose data the summary lacks (a summary from
 * before it existed) is skipped.
 */
export const STATS = ["week", "next", "race", "weeks", "month", "year", "streak", "last"] as const;
export type StatsScreen = (typeof STATS)[number];
/**
 * Whether the summary has what a screen shows: one cached before the 12 weeks, the month or the
 * streak lacks them; the next workout and the race need a Runna plan with one ahead.
 */
export function shows(screen: StatsScreen, summary: Summary): boolean {
  if (screen === "next") return summary.plan !== undefined && summary.plan.next !== null;
  if (screen === "race") return summary.plan !== undefined && summary.plan.race !== null;
  if (screen === "weeks") return summary.weeks !== undefined;
  if (screen === "month") return summary.month !== undefined;
  if (screen === "streak") return summary.streak !== undefined;
  return true;
}

/** The index one screen further, past the screens with nothing to show: every turn of the wheel shows another one. */
function moved(state: State, by: 1 | -1): number {
  let index = state.index + by;
  for (let i = 0; i < STATS.length && state.summary !== null; i++) {
    const screen = STATS[((index % STATS.length) + STATS.length) % STATS.length]!;
    if (shows(screen, state.summary)) break;
    index += by;
  }
  return index;
}

/** Where a new activity sends the screens. */
const LAST_INDEX = STATS.indexOf("last");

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
export function boot(saved: Stored, now: number, rotate = false): State {
  const token = saved.device_token;
  return {
    view: token === null ? "pairing" : saved.last_summary === null ? "loading" : "stats",
    shownAt: now,
    token,
    pairing: null,
    firstname: "",
    helloUntil: 0,
    summary: token === null ? null : saved.last_summary,
    summaryAt: 0,
    lastActivityId: token === null ? null : saved.last_activity_id,
    pending: null,
    dueAt: now,
    failures: 0,
    wifiAt: null,
    wifiLostAt: null,
    offline: false,
    index: 0,
    rotate,
    unlinkFailed: false,
  };
}

/** The request the state calls for next: the summary once linked, else the pairing's status, else a new code. */
export function wanted(state: State): Call {
  if (state.token !== null) return state.view === "unlinking" ? "unlink" : "summary";
  return state.pairing === null ? "pair" : "status";
}

/** When the machine next needs a tick, whatever the screen shows. */
export function wakeAt(state: State): number {
  let at = Infinity;
  if (state.pending === null) {
    if (state.wifiAt !== null) at = state.wifiAt;
    else if (!state.offline) at = Math.min(at, state.dueAt);
  }
  if (state.view === "hello") at = Math.min(at, state.helloUntil);
  if (state.pairing !== null) at = Math.min(at, state.pairing.expiresAt);
  return at;
}

function show(state: State, view: View, now: number): State {
  return view === state.view ? state : { ...state, view, shownAt: now };
}

/** Back to a new pairing, with nothing kept from the account the bar was linked to. */
function unlink(state: State, now: number): State {
  return show(
    { ...state, token: null, summary: null, summaryAt: 0, lastActivityId: null, pairing: null, dueAt: now, failures: 0, index: 0, unlinkFailed: false },
    "pairing",
    now,
  );
}

interface Outcome {
  state: State;
  save: boolean;
}

const only = (state: State): Outcome => ({ state, save: false });

/** A summary came in: kept, and if its last activity is new, announced on the last activity's screen. */
function received(state: State, summary: Summary, now: number): Outcome {
  let next: State = { ...state, summary, summaryAt: now, failures: 0, dueAt: now + REFRESH_MS };
  if (next.view === "loading") next = show(next, "stats", now);

  const id = summary.last?.id ?? null;
  // The first summary after pairing, or ever, has nothing to compare with: it announces nothing.
  const fresh = id !== null && state.lastActivityId !== null && id !== state.lastActivityId;
  next = { ...next, lastActivityId: id ?? state.lastActivityId };
  if (fresh && next.view === "stats") next = { ...next, index: LAST_INDEX, shownAt: now };
  return { state: next, save: true };
}

/** A request went unanswered: maybe the Wi-Fi, which is checked at once. */
function unanswered(state: State, reply: Reply, now: number): State {
  return reply.type === "failed" && reply.network === true ? { ...state, wifiAt: now } : state;
}

function onReply(state: State, call: Call, reply: Reply, now: number): Outcome {
  if (call === "unlink") {
    if (reply.type === "unlinked" || reply.type === "unauthorized" || reply.type === "not_linked") {
      return { state: unlink(state, now), save: true };
    }
    // Still linked: back to the question, which says it did not work.
    return only(unanswered(show({ ...state, unlinkFailed: true, dueAt: now + REFRESH_MS }, "confirm", now), reply, now));
  }

  if (reply.type === "unauthorized" || reply.type === "not_linked") {
    // During a pairing, the code's token is unknown or not linked yet: a new code. Once linked,
    // the account was unlinked from the backend: everything goes.
    if (call === "summary") return { state: unlink(state, now), save: true };
    return only({ ...state, pairing: null, dueAt: now, failures: 0 });
  }

  if (call === "pair") {
    if (reply.type !== "pair_code") {
      const failures = state.failures + 1;
      return only(unanswered({ ...state, failures, dueAt: now + backoff(failures, PAIR_RETRY.first, PAIR_RETRY.max) }, reply, now));
    }
    const pairing = { code: reply.code, token: reply.token, since: now, expiresAt: now + reply.expiresInMs, pollMs: reply.pollMs };
    return only(show({ ...state, pairing, failures: 0, dueAt: now + reply.pollMs }, "pairing", now));
  }

  if (call === "status") {
    const pairing = state.pairing;
    if (pairing === null) return only({ ...state, dueAt: now });
    if (reply.type === "linked") {
      const linked = {
        ...state,
        token: pairing.token,
        pairing: null,
        firstname: reply.firstname,
        helloUntil: now + HELLO_MS,
        lastActivityId: null,
        failures: 0,
        dueAt: now,
      };
      return { state: show(linked, "hello", now), save: true };
    }
    if (reply.type === "expired") return only({ ...state, pairing: null, dueAt: now, failures: 0 });
    // Pending, or a failure: the code stays on screen and the status is asked again.
    const failures = reply.type === "pending" ? 0 : state.failures + 1;
    return only(unanswered({ ...state, failures, dueAt: now + pairing.pollMs }, reply, now));
  }

  const outcome: Outcome =
    reply.type === "summary"
      ? received(state, reply.summary, now)
      : only(
          unanswered(
            { ...state, failures: state.failures + 1, dueAt: now + backoff(state.failures + 1, SUMMARY_RETRY.first, SUMMARY_RETRY.max) },
            reply,
            now,
          ),
        );
  // A summary that was on its way when the unlinking was confirmed does not hold the unlinking back.
  return state.view === "unlinking" ? { ...outcome, state: { ...outcome.state, dueAt: now } } : outcome;
}

function onWifi(state: State, wifi: Wifi, now: number): State {
  if (wifi === "down") return { ...state, offline: true, wifiAt: now + WIFI_MS, wifiLostAt: state.wifiLostAt ?? now };
  if (wifi === "connecting") {
    // Coming up, as when the bar just woke: the screen stays, until it takes too long.
    const lostAt = state.wifiLostAt ?? now;
    return { ...state, offline: state.offline || now - lostAt >= WIFI_GRACE_MS, wifiAt: now + CONNECTING_MS, wifiLostAt: lostAt };
  }
  // Up, or the bar could not tell: the backend is tried again, at once if the Wi-Fi was not up.
  const waited = state.offline || state.wifiLostAt !== null;
  return { ...state, offline: false, wifiAt: null, wifiLostAt: null, dueAt: waited ? now : state.dueAt };
}

/** Leaves the confirmation for the screen it came from. */
function cancel(state: State, now: number): State {
  return show({ ...state, unlinkFailed: false }, state.summary === null ? "loading" : "stats", now);
}

/** Moves the clock on: the hello ends, a code expires. */
function onTime(state: State, now: number): State {
  let next = state;
  if (next.view === "hello" && now >= next.helloUntil) next = show(next, next.summary === null ? "loading" : "stats", now);
  if (next.pairing !== null && now >= next.pairing.expiresAt && next.pending === null) next = { ...next, pairing: null, dueAt: now };
  return next;
}

/** The next request, if one is due and none is on its way: the Wi-Fi first, the backend only once it is up. */
function due(state: State, now: number): Request | null {
  if (state.pending !== null) return null;
  if (state.wifiAt !== null) return now >= state.wifiAt ? "wifi" : null;
  if (!state.offline && now >= state.dueAt) return wanted(state);
  return null;
}

export function step(state: State, event: Event, now: number): Step {
  let outcome: Outcome = only(state);

  if (event.type === "reply") {
    // Only the answer to the request on its way counts.
    if (state.pending !== event.call) return { state, send: null, save: null };
    outcome = onReply({ ...state, pending: null }, event.call, event.reply, now);
  } else if (event.type === "wifi") {
    if (state.pending !== "wifi") return { state, send: null, save: null };
    outcome = only(onWifi({ ...state, pending: null }, event.wifi, now));
  } else if (state.view === "confirm") {
    // Only the big button unlinks; every other key cancels.
    if (event.type === "start") outcome = only(show({ ...state, unlinkFailed: false, dueAt: now }, "unlinking", now));
    else if (event.type === "wheel" || event.type === "refresh") outcome = only(cancel(state, now));
  } else if (event.type === "unlink") {
    if (state.token === null || (state.view !== "stats" && state.view !== "loading")) return { state, send: null, save: null };
    outcome = only(show(state, "confirm", now));
  } else if (event.type === "start") {
    if (state.view !== "stats") return { state, send: null, save: null };
    outcome = only({ ...state, rotate: !state.rotate, shownAt: now });
  } else if (event.type === "rotate") {
    if (state.view !== "stats" || !state.rotate || state.offline) return { state, send: null, save: null };
    outcome = only({ ...state, index: moved(state, 1), shownAt: now });
  } else if (event.type === "wheel") {
    if (state.view !== "stats" || state.offline) return { state, send: null, save: null };
    outcome = only({ ...state, index: moved(state, event.step), shownAt: now });
  } else if (event.type === "refresh") {
    // Only a linked bar has a summary to fetch; one already on its way will do. While the Wi-Fi
    // is not up, it is checked again at once instead.
    if (state.token === null || state.view === "hello") return { state, send: null, save: null };
    outcome = only(state.wifiAt !== null ? { ...state, wifiAt: now } : { ...state, dueAt: now });
  }

  let next = onTime(outcome.state, now);
  const send = due(next, now);
  if (send !== null) next = { ...next, pending: send };
  return { state: next, send, save: outcome.save ? stored(next) : null };
}
