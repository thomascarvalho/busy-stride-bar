import assert from "node:assert/strict";
import { test } from "node:test";
import { textWidth } from "../src/fonts.ts";

test("widths match strings measured on the bar (firmware 1.5.1)", () => {
  const measured: [Parameters<typeof textWidth>[0], string, number][] = [
    ["extra_large", "23.4", 26],
    ["extra_large", "1234", 28],
    ["extra_large", "5:06", 26],
    ["extra_large", "+85", 22],
    ["extra_large", "10.2", 23],
    ["extra_large", "1.2K", 23],
    ["tiny", "km", 9],
    ["tiny", "/km", 14],
    ["tiny", "km/h", 18],
    ["tiny", "+45 KM", 25],
    ["tiny", "YESTERDAY", 39],
    ["tiny", "OF 30", 19],
    ["tiny", "ON YOUR PHONE", 57],
    ["bold", "WEEK", 29],
    ["bold", "YEAR", 26],
    ["bold", "LAST", 26],
  ];
  for (const [font, text, width] of measured) assert.equal(textWidth(font, text), width, `${font} "${text}"`);
});
