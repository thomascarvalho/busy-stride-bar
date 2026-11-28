// The pairing screen: the code to type on the phone, and the address to type it at. Pure.

import type { DisplayElement } from "@shared/device";
import { back, COLORS, FRONT, logo, text } from "./common.ts";

/** The address scrolls at this rate, in pixels per minute, once it has been still for a moment. */
const SCROLL = { rate: 2400, startDelay: 800 };
/** An upper bound on a `small` character's width with its gap, to know how long the scroll lasts. */
const SMALL_ADVANCE = 6;

export const CODE_PAGE_MS = 3000;

/** How long the address page stays: long enough for it to scroll to its end once, 3 s at least. */
export function addressPageMs(address: string): number {
  const overflow = Math.max(0, address.length * SMALL_ADVANCE - FRONT.width);
  return Math.max(3000, SCROLL.startDelay + Math.ceil((overflow * 60_000) / SCROLL.rate) + 1000);
}

/** The page shown `ms` after the screen came up: the code, then the address, in turn. */
export function pairingPage(ms: number, address: string): { page: "code" | "address"; msLeft: number } {
  const cycle = CODE_PAGE_MS + addressPageMs(address);
  const into = ms % cycle;
  return into < CODE_PAGE_MS ? { page: "code", msLeft: CODE_PAGE_MS - into } : { page: "address", msLeft: cycle - into };
}

export function pairingFrame(code: string, address: string, page: "code" | "address"): DisplayElement[] {
  // The code and the hint share an id: going back to the code replaces the hint in the same draw,
  // instead of clearing the whole front first and leaving it blank for a moment.
  const front: DisplayElement[] =
    page === "code"
      ? // The logo on the left, the code centred in the room left of it.
        [logo(), text("front", "line", code, "extra_large", COLORS.plain, 41, 0, "top_mid")]
      : [
          text("front", "line", "ON YOUR PHONE", "tiny", COLORS.dim, FRONT.left, 0, "top_left"),
          {
            ...text("front", "address", address, "small", COLORS.accent, FRONT.left, 8, "top_left"),
            width: FRONT.width - FRONT.left,
            scroll_rate: SCROLL.rate,
            scroll_start_delay: SCROLL.startDelay,
            // One pass per page: the page is gone before it would start again.
            scroll_repeat_delay: 60_000,
          },
        ];

  return [...front, ...back("PAIR", `Code: ${code}`, address, ["On your phone, open the address", "and type the code. Back: quit"])];
}
