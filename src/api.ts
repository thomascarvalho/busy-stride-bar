// Calls to the Stride Bar backend. Statuses and bodies become replies the state machine reads;
// reading them is pure, only `call` touches the network.

import { readSummary, type Summary } from "./summary.ts";

/** What the app needs of a response: the runtime's `fetch` gives it, and so does the demo backend. */
export interface HttpResponse {
  status: number;
  text(): Promise<string>;
}

export type Fetch = (url: string, init: { method: string; headers: Record<string, string> }) => Promise<HttpResponse>;

export type Reply =
  | { type: "pair_code"; code: string; token: string; expiresInMs: number; pollMs: number }
  | { type: "pending" }
  | { type: "linked"; firstname: string }
  | { type: "expired" }
  | { type: "summary"; summary: Summary }
  /** DELETE /bar/device went through. */
  | { type: "unlinked" }
  | { type: "unauthorized" }
  | { type: "not_linked" }
  /**
   * The network, a timeout, a 5xx or a body the app cannot read: try again later. `network` when
   * no answer came at all, which may mean the Wi-Fi is down.
   */
  | { type: "failed"; reason: string; network?: true };

/** A backend that has not answered after this long is counted as failed. */
export const TIMEOUT_MS = 10_000;

/** Pair codes as the backend makes them. */
const PAIR_CODE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
/** 32 random bytes, base64url. */
const DEVICE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const failed = (reason: string): Reply => ({ type: "failed", reason });

function common(status: number): Reply | null {
  if (status === 401) return { type: "unauthorized" };
  if (status === 409) return { type: "not_linked" };
  if (status === 429) return failed("rate limited");
  if (status !== 200) return failed(`HTTP ${status}`);
  return null;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** POST /pair. The poll interval is kept between 2 and 60 s whatever the backend says. */
export function readPair(status: number, body: unknown): Reply {
  const error = common(status);
  if (error !== null) return error;
  if (!isObject(body) || typeof body.pair_code !== "string" || typeof body.device_token !== "string") return failed("bad pair reply");
  if (!PAIR_CODE.test(body.pair_code) || !DEVICE_TOKEN.test(body.device_token)) return failed("bad pair reply");
  const expiresIn = typeof body.expires_in === "number" && body.expires_in > 0 ? body.expires_in : 600;
  const poll = typeof body.poll_interval === "number" ? Math.min(60, Math.max(2, body.poll_interval)) : 5;
  return { type: "pair_code", code: body.pair_code, token: body.device_token, expiresInMs: expiresIn * 1000, pollMs: poll * 1000 };
}

/** GET /pair/status. */
export function readStatus(status: number, body: unknown): Reply {
  const error = common(status);
  if (error !== null) return error;
  if (!isObject(body)) return failed("bad status reply");
  if (body.status === "pending") return { type: "pending" };
  if (body.status === "expired") return { type: "expired" };
  if (body.status === "linked") return { type: "linked", firstname: typeof body.firstname === "string" ? body.firstname : "" };
  return failed("bad status reply");
}

/** GET /bar/summary. */
export function readSummaryReply(status: number, body: unknown): Reply {
  const error = common(status);
  if (error !== null) return error;
  const summary = readSummary(body);
  return summary === null ? failed("bad summary") : { type: "summary", summary };
}

/** DELETE /bar/device: 204. A 401 means the backend no longer knows the device, which is what was asked. */
export function readUnlink(status: number): Reply {
  if (status === 204 || status === 200 || status === 401) return { type: "unlinked" };
  return failed(`HTTP ${status}`);
}

export type Call = "pair" | "status" | "summary" | "unlink";

/** Which activities the summary counts. */
export type Sport = "run" | "ride" | "all";

const ROUTES: Record<Call, { method: string; path: (sport: Sport) => string; read: (status: number, body: unknown) => Reply }> = {
  pair: { method: "POST", path: () => "/pair", read: readPair },
  status: { method: "GET", path: () => "/pair/status", read: readStatus },
  summary: { method: "GET", path: (sport) => `/bar/summary?sport=${sport}`, read: readSummaryReply },
  unlink: { method: "DELETE", path: () => "/bar/device", read: readUnlink },
};

/**
 * Makes one call and always resolves, exactly once, with a reply: never rejects. After
 * `TIMEOUT_MS` the call counts as failed, and a late answer is dropped.
 */
export function call(fetch: Fetch, base: string, what: Call, token: string | null, sport: Sport = "run"): Promise<Reply> {
  const route = ROUTES[what];
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token !== null) headers.Authorization = `Bearer ${token}`;

  return new Promise((resolve) => {
    let done = false;
    const finish = (reply: Reply) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(reply);
    };
    const timer = setTimeout(() => finish({ type: "failed", reason: `no reply in ${TIMEOUT_MS / 1000} s`, network: true }), TIMEOUT_MS);

    fetch(`${base}${route.path(sport)}`, { method: route.method, headers })
      .then(async (res) => {
        const text = await res.text();
        let body: unknown = null;
        try {
          body = text === "" ? null : JSON.parse(text);
        } catch {
          body = null;
        }
        finish(route.read(res.status, body));
      })
      .catch((error: unknown) => finish({ type: "failed", reason: error instanceof Error ? error.message : String(error), network: true }));
  });
}
