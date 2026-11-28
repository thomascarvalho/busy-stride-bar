// The screens between the stats: the hello once paired, loading, waiting for a code. Pure.

import type { DisplayElement, TextElement } from "@shared/device";
import { measured } from "../fonts.ts";
import { AFTER_LOGO, back, COLORS, firstFitting, logo, text } from "./common.ts";

/**
 * A first name the front can draw: capitals, accents dropped, letters, spaces and hyphens only,
 * every character measured. Empty when nothing is left.
 */
export function displayName(firstname: string): string {
  const plain = typeof firstname.normalize === "function" ? firstname.normalize("NFD").replace(/[̀-ͯ]/g, "") : firstname;
  const name = plain
    .toUpperCase()
    .replace(/[^A-Z -]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return measured("bold", name) && measured("extra_large", name) ? name : "";
}

/** A message centred on the front: in big letters when it fits, else in bold. */
function centred(id: string, candidates: readonly string[], color: string): TextElement[] {
  return firstFitting(
    candidates.flatMap((value) => [
      text("front", id, value, "extra_large", color, 36, 3, "top_mid"),
      text("front", id, value, "bold", color, 36, 4, "top_mid"),
    ]),
    [],
  );
}

export function helloFrame(firstname: string): DisplayElement[] {
  const name = displayName(firstname);
  const words = name === "" ? ["HELLO!"] : [`HI ${name}!`, `HI ${name.split(" ")[0]}!`, "HI!"];
  return [
    ...centred("message", words, COLORS.good),
    ...back("PAIRED", firstname === "" ? "Hello!" : `Hello ${firstname}!`, "Your stats are on their way", []),
  ];
}

/**
 * Waiting: for the first summary, or for a pairing code. After a failure the bar says it is
 * trying again, and when.
 */
/** A word in bold next to the app's logo: the screens between the stats. */
function besideLogo(id: string, value: string, color: string): DisplayElement[] {
  return [logo(), text("front", id, value, "bold", color, AFTER_LOGO, 4, "top_left")];
}

export function waitingFrame(what: "loading" | "pairing", failures: number, retryInMs: number): DisplayElement[] {
  if (failures > 0) {
    const seconds = Math.max(1, Math.ceil(retryInMs / 1000));
    return [
      ...besideLogo("message", "RETRYING", COLORS.accent),
      ...back("NO REPLY", "Can't reach the Stride Bar server", `Trying again in ${seconds} s`, ["Back: quit"]),
    ];
  }
  return [
    ...besideLogo("message", what === "loading" ? "LOADING" : "PAIRING", COLORS.dim),
    ...back(what === "loading" ? "LOADING" : "PAIR", what === "loading" ? "Fetching your stats" : "Asking for a code", "One moment", ["Back: quit"]),
  ];
}

/** The Wi-Fi is down: nothing to do but wait for it. */
export function offlineFrame(): DisplayElement[] {
  return [
    ...centred("message", ["NO WI-FI"], COLORS.accent),
    ...back("OFFLINE", "No Wi-Fi", "Checking again every 30 s", ["OK: check now   Back: quit"]),
  ];
}

/** OK held: the bar asks before it forgets the account. */
export function confirmFrame(failed: boolean): DisplayElement[] {
  return [
    text("front", "message", "UNLINK?", "bold", COLORS.accent, 36, 0, "top_mid"),
    text("front", "hint", failed ? "NO REPLY. RETRY?" : "BUTTON: YES", "tiny", COLORS.dim, 36, 12, "center"),
    ...back(
      "UNLINK?",
      failed ? "That did not go through" : "Unlink this bar from Strava",
      "It forgets your account and pairs again",
      ["Button: unlink", "Wheel or OK: cancel   Back: quit"],
    ),
  ];
}

export function unlinkingFrame(): DisplayElement[] {
  return [...centred("message", ["UNLINKING"], COLORS.dim), ...back("UNLINK", "Unlinking this bar", "One moment", ["Back: quit"])];
}
