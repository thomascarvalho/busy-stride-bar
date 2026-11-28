// The settings described by appmeta/settings.json. Pure: reading them from the device is main.ts's job.

/** Must match "version" in appmeta/settings.json. */
export const SETTINGS_VERSION = 1;

export interface Settings {
  /** A chime when a new activity comes in. */
  sound: boolean;
}

/** Mirrors the "default" of every field in appmeta/settings.json. */
export const DEFAULTS: Settings = { sound: true };

/** Reads the stored values; anything missing or of the wrong type falls back to its default. */
export function readSettings(values: Record<string, unknown> | null | undefined): Settings {
  const stored = values ?? {};
  return { sound: typeof stored["sound"] === "boolean" ? stored["sound"] : DEFAULTS.sound };
}
