// Building blocks shared by every screen. Pure.

import type { Align, DeviceFont, DisplayElement, RectangleElement, TextElement } from "@shared/device";
import { GLYPH_ROWS, textWidth } from "../fonts.ts";

export const FRONT = { width: 72, left: 1, right: 71 };
/** The system draws its status icons in a column on the right of the back display. */
export const BACK = { left: 4, right: 144 };

export const COLORS = {
  plain: "#FFFFFFFF",
  dim: "#FFFFFF80",
  /** The app's accent: the gauges on their way to a goal, being behind the year's pace. */
  accent: "#FF9F1AFF",
  /** A goal reached, being ahead of the year's pace. */
  good: "#40FF70FF",
  /** Where the year's gauge should be by today. */
  marker: "#FFFFFFFF",
  track: "#FFFFFF28",
  /**
   * Each screen's own colour, so that it is told at a glance: the week orange (its gauge's and
   * bars' accent), the training plan blue, the 12 weeks violet, the month cyan, the year gold, the
   * streak green, the last activity pink.
   */
  week: "#FF9F1AFF",
  trend: "#A87BFFFF",
  month: "#30C8FFFF",
  year: "#FFC83DFF",
  last: "#FF5A8CFF",
  plan: "#4F7DFFFF",
  /** The average's line behind the 12 weeks: seen between and above the columns. */
  average: "#FFFFFF70",
} as const;

export const BACK_BRIGHT = "#FFFFFFFF";
export const BACK_DIM = "#FFFFFF90";

/** The gap between a big figure and its unit, in columns. */
export const GAP = 2;
/**
 * The gap the label and the context line keep from everything else: with less, a unit and a word
 * on nearly the same rows read as one ("km/hTODAY").
 */
export const SPACE = 3;

export function text(
  display: "front" | "back",
  id: string,
  value: string,
  font: DeviceFont,
  color: string,
  x: number,
  y: number,
  align: Align,
): TextElement {
  return { type: "text", id, text: value, font, color, x, y, align, display };
}

export function box(display: "front" | "back", id: string, color: string, x: number, y: number, width: number, height: number): RectangleElement {
  return { type: "rectangle", id, x, y, width, height, fill: "solid", fill_colors: [color], border_width: 0, display };
}

/** The columns a front text covers, from its first lit pixel to its last. */
export function span(element: TextElement): { from: number; to: number } {
  const width = element.width ?? textWidth(element.font, element.text);
  if (element.align === "top_right" || element.align === "mid_right" || element.align === "bottom_right") {
    return { from: element.x - width + 1, to: element.x };
  }
  if (element.align === "top_mid" || element.align === "center" || element.align === "bottom_mid") {
    const from = element.x - Math.floor(width / 2);
    return { from, to: from + width - 1 };
  }
  return { from: element.x, to: element.x + width - 1 };
}

/** The rows a front text can light. `mid` alignments are only used, and measured, for `tiny`. */
export function rows(element: TextElement): { top: number; bottom: number } {
  const glyphs = GLYPH_ROWS[element.font];
  if (glyphs === undefined) throw new Error(`no rows for the ${element.font} font`);
  if (element.align?.startsWith("mid") || element.align === "center") {
    if (element.font !== "tiny") throw new Error(`mid alignment measured for tiny only, not ${element.font}`);
    // A `tiny` text centred on y lights rows y - 2 to y + 1, its descenders y + 2.
    return { top: element.y - 2, bottom: element.y + 2 };
  }
  return { top: element.y + glyphs.top, bottom: element.y + glyphs.bottom };
}

/** The pixels an element covers on the front: columns and rows, inclusive. */
export function extent(element: DisplayElement): { left: number; right: number; top: number; bottom: number } {
  if (element.type === "rectangle") {
    return { left: element.x, right: element.x + element.width - 1, top: element.y, bottom: element.y + element.height - 1 };
  }
  if (element.type === "text") {
    const { from, to } = span(element);
    const { top, bottom } = rows(element);
    return { left: from, right: to, top, bottom };
  }
  return { left: element.x, right: element.x + 7, top: element.y, bottom: element.y + 7 };
}

/** Whether two texts come closer than `gap` columns on rows they share. */
export function crowds(a: TextElement, b: TextElement, gap = GAP): boolean {
  const ea = extent(a);
  const eb = extent(b);
  if (ea.bottom < eb.top || eb.bottom < ea.top) return false;
  return !(ea.right + gap < eb.left || eb.right + gap < ea.left);
}

/** Whether a text stays inside the front's 72 columns and 16 rows. */
export function inside(element: TextElement): boolean {
  const e = extent(element);
  return e.left >= 0 && e.right < FRONT.width && e.top >= 0 && e.bottom < 16;
}

/** The first of `candidates` that stays on screen and clear of every text in `placed`, or none. */
export function firstFitting(candidates: readonly TextElement[], placed: readonly TextElement[]): TextElement[] {
  for (const candidate of candidates) {
    if (inside(candidate) && placed.every((other) => !crowds(candidate, other, SPACE))) return [candidate];
  }
  return [];
}

/** The big figure on the left: `extra_large`, rows 2 to 11. */
export function bigLeft(id: string, value: string, color: string): TextElement {
  return text("front", id, value, "extra_large", color, FRONT.left, 0, "top_left");
}

/** A unit right after a big figure, on its baseline: `tiny`, rows 8 to 11. */
export function unitAfter(big: TextElement, id: string, unit: string, color: string): TextElement {
  return text("front", id, unit, "tiny", color, span(big).to + GAP + 1, 7, "top_left");
}

/**
 * The screen's name in the top right corner: in `bold` (rows 2 to 8) when there is room for it,
 * otherwise in `tiny` (rows 2 to 5), above the units; nothing if even that does not fit.
 */
export function label(value: string, placed: readonly TextElement[], fonts: readonly ("bold" | "tiny")[] = ["bold", "tiny"]): TextElement[] {
  const variants = {
    bold: text("front", "label", value, "bold", COLORS.dim, FRONT.right, 0, "top_right"),
    tiny: text("front", "label", value, "tiny", COLORS.dim, FRONT.right, 4, "mid_right"),
  };
  return firstFitting(
    fonts.map((font) => variants[font]),
    placed,
  );
}

/** A line low on the right, above the gauge: `tiny`, rows 10 to 13. The first of `values` that fits. */
export function context(values: readonly string[], color: string, placed: readonly TextElement[]): TextElement[] {
  return firstFitting(
    values.map((value) => text("front", "context", value, "tiny", color, FRONT.right, 12, "mid_right")),
    placed,
  );
}

/** A gauge on the bottom row, filled up to `value` out of `goal`. */
export function gauge(value: number, goal: number, color: string): DisplayElement[] {
  const elements: DisplayElement[] = [box("front", "track", COLORS.track, 0, 15, FRONT.width, 1)];
  const filled = goal <= 0 ? 0 : Math.min(FRONT.width, Math.round((FRONT.width * Math.max(0, value)) / goal));
  if (filled > 0) elements.push(box("front", "gauge", color, 0, 15, filled, 1));
  return elements;
}

/** The back's layout: a big title, a value line, a detail line and up to three lines of help. */
export function back(title: string, value: string, detail: string, help: readonly string[]): DisplayElement[] {
  const elements: DisplayElement[] = [
    text("back", "b_title", title, "extra_large", BACK_BRIGHT, BACK.left, 0, "top_left"),
    text("back", "b_value", value, "bold", BACK_BRIGHT, BACK.left, 18, "top_left"),
  ];
  if (detail !== "") elements.push(text("back", "b_detail", detail, "small", BACK_DIM, BACK.left, 32, "top_left"));
  help
    .filter((line) => line !== "")
    .slice(0, 3)
    .forEach((line, i) => elements.push(text("back", `b_help${i}`, line, "tiny", BACK_DIM, BACK.left, 48 + i * 10, "top_left")));
  return elements;
}

/** The help on the back of every stats screen, for now. */
export const STATS_HELP: readonly string[] = ["Wheel: next   OK: refresh   Back: quit"];

/**
 * Columns of `values`, one per value, `barWidth` wide with `gap` columns between them, from
 * column `x`, standing on row `bottom` and at most `height` rows tall, scaled to the largest
 * value. A value of 0 still shows as one dim row, so every slot is visible; `colorOf` colours the
 * others (null for an empty slot left out, such as a day still to come).
 */
export function bars(
  id: string,
  values: readonly number[],
  layout: { x: number; bottom: number; height: number; barWidth: number; gap: number },
  colorOf: (index: number) => string | null,
): DisplayElement[] {
  const max = Math.max(0, ...values);
  const elements: DisplayElement[] = [];
  values.forEach((value, i) => {
    const color = colorOf(i);
    if (color === null) return;
    const x = layout.x + i * (layout.barWidth + layout.gap);
    if (value <= 0 || max <= 0) {
      elements.push(box("front", `${id}${i}`, COLORS.track, x, layout.bottom, layout.barWidth, 1));
      return;
    }
    // Rounded up: the smallest activity still shows as a bar.
    const height = Math.max(1, Math.ceil((layout.height * value) / max));
    elements.push(box("front", `${id}${i}`, color, x, layout.bottom - height + 1, layout.barWidth, height));
  });
  return elements;
}

/**
 * Slots along the bottom row, `width` columns each with `gap` between them, from column `x`:
 * coloured by `colorOf`, or left out when it returns null (a day or a month still to come).
 */
export function strip(id: string, count: number, layout: { x: number; width: number; gap: number }, colorOf: (index: number) => string | null): DisplayElement[] {
  const elements: DisplayElement[] = [];
  for (let i = 0; i < count; i++) {
    const color = colorOf(i);
    if (color !== null) elements.push(box("front", `${id}${i}`, color, layout.x + i * (layout.width + layout.gap), 15, layout.width, 1));
  }
  return elements;
}

/** The app's icon on the front, reused from appmeta/ by path: there is no second copy to keep in step. */
export const LOGO_PATH = "appmeta/icon_front_8x8.png";

/** The icon at the left edge, centred on the front's height. */
export function logo(): DisplayElement {
  return { type: "image", id: "logo", path: LOGO_PATH, x: FRONT.left, y: 4, display: "front" };
}

/** Where a text next to the logo starts: past the icon and a gap. */
export const AFTER_LOGO = FRONT.left + 8 + 3;
