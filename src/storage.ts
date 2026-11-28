// The one value the app keeps in localStorage: its device token, the last activity it announced
// and the last summary, so the stats show up the moment the app starts.

import { readSummary, type Summary } from "./summary.ts";

export interface Stored {
  device_token: string | null;
  last_activity_id: string | null;
  last_summary: Summary | null;
}

export const EMPTY: Stored = { device_token: null, last_activity_id: null, last_summary: null };

interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const KEY = "state";

/** What is stored, field by field: anything unreadable is dropped, not trusted. */
export function readStored(raw: string | null): Stored {
  if (raw === null) return EMPTY;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return EMPTY;
  }
  if (typeof value !== "object" || value === null) return EMPTY;
  const { device_token, last_activity_id, last_summary } = value as Record<string, unknown>;
  const token = typeof device_token === "string" && /^[A-Za-z0-9_-]{43}$/.test(device_token) ? device_token : null;
  return {
    device_token: token,
    last_activity_id: typeof last_activity_id === "string" ? last_activity_id : null,
    // A summary without the token it was fetched with belongs to nobody.
    last_summary: token === null ? null : readSummary(last_summary),
  };
}

/**
 * Loads and saves the stored value. Every `setItem` rewrites the app's whole store to flash, so a
 * save only writes when the value differs from what is stored.
 */
export class StoredValue {
  private readonly store: Store | undefined;
  private saved: string | null = null;

  constructor(store: Store | undefined) {
    this.store = store;
  }

  load(): Stored {
    try {
      const raw = this.store?.getItem(KEY) ?? null;
      this.saved = raw;
      return readStored(raw);
    } catch {
      return EMPTY;
    }
  }

  /** @returns An error message when the write failed, undefined otherwise. */
  save(value: Stored): string | undefined {
    if (this.store === undefined) return undefined;
    const raw = JSON.stringify(value);
    if (raw === this.saved) return undefined;
    try {
      this.store.setItem(KEY, raw);
      this.saved = raw;
      return undefined;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }
}
