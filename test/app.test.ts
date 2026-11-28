import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayElement, TextElement } from "../shared/device.ts";
import { dayNumber } from "../src/calendar.ts";
import { demoSummary } from "../src/demo.ts";
import { boot, type State } from "../src/machine.ts";
import { frame, ROTATE_MS, screenAt, screensFor, statusLine, updatedLine } from "../src/screens/app.ts";
import { DEFAULT_GOALS } from "../src/summary.ts";

const TODAY = dayNumber("2026-11-28")!;
const NOW = Date.UTC(2026, 10, 28, 9, 42);
const SUMMARY = demoSummary(TODAY);
const TOKEN = "e".repeat(43);
const context = { now: NOW, today: TODAY, offsetMinutes: 60, address: "stridebar.example.workers.dev", goals: DEFAULT_GOALS, race: null };

const stats = (changes: Partial<State> = {}): State => ({
  ...boot({ device_token: TOKEN, last_activity_id: null, last_summary: SUMMARY }, NOW),
  summaryAt: NOW - 60_000,
  ...changes,
});
const byId = (elements: DisplayElement[], id: string) => elements.find((el) => el.id === id);
const backText = (elements: DisplayElement[], id: string) => (elements.find((el) => el.display === "back" && el.id === id) as TextElement | undefined)?.text;

test("the time of the last update, in the bar's time", () => {
  assert.equal(updatedLine(Date.UTC(2026, 10, 28, 9, 5), NOW, 60), "Updated 10:05");
  assert.equal(updatedLine(Date.UTC(2026, 10, 27, 22, 30), NOW, 60), "Updated 27 Nov");
  assert.equal(updatedLine(Date.UTC(2026, 10, 27, 23, 30), NOW, 60), "Updated 00:30");
});

test("the back says how fresh the stats are", () => {
  assert.equal(statusLine(stats(), NOW, 60), "Updated 10:41");
  assert.equal(statusLine(stats({ pending: "summary" }), NOW, 60), "Updating...");
  assert.equal(statusLine(stats({ failures: 2 }), NOW, 60), "No reply from the server, retrying");
  // Read from storage: the backend's own time.
  assert.equal(statusLine(stats({ summaryAt: 0 }), NOW, 60), "Updated 08:00");
  assert.equal(statusLine(stats({ summaryAt: 0, summary: { ...SUMMARY, updated_at: "" } }), NOW, 60), "");

  const elements = frame(stats(), context).elements;
  assert.equal(backText(elements, "b_help0"), "Wheel: next   OK: refresh   Back: quit");
  assert.equal(backText(elements, "b_help1"), "Button: auto (off)   Hold OK: unlink");
  assert.equal(backText(elements, "b_help2"), "Updated 10:41");
  assert.equal(backText(frame(stats({ rotate: true }), context).elements, "b_help1"), "Button: auto (on)   Hold OK: unlink");
});

test("a mark in the corner while fetching (white) or after a failure (orange), and nothing otherwise", () => {
  for (const index of [0, 1, 2]) {
    assert.equal(byId(frame(stats({ index }), context).elements, "status"), undefined);
    const fetching = byId(frame(stats({ index, pending: "summary" }), context).elements, "status") as { x: number; y: number; fill_colors: string[] };
    assert.deepEqual([fetching.x, fetching.y, fetching.fill_colors[0]], [70, 0, "#FFFFFFFF"]);
    const failed = byId(frame(stats({ index, failures: 1 }), context).elements, "status") as { fill_colors: string[] };
    assert.equal(failed.fill_colors[0], "#FF9F1AFF");
  }
});

test("offline, every view gives way to NO WI-FI", () => {
  for (const view of ["stats", "loading", "pairing", "hello"] as const) {
    const elements = frame(stats({ view, offline: true }), context).elements;
    const front = elements.filter((el): el is TextElement => el.display === "front" && el.type === "text");
    assert.deepEqual(
      front.map((el) => el.text),
      ["NO WI-FI"],
      view,
    );
    assert.equal(front[0]!.font, "extra_large");
  }
});

const RACE = { name: "Paris Marathon", day: TODAY + 134 };

test("the race screen is there until the day of the race, and gone the day after", () => {
  assert.deepEqual(screensFor(null, TODAY), ["week", "year", "last"]);
  assert.deepEqual(screensFor(RACE, TODAY), ["week", "year", "last", "race"]);
  assert.deepEqual(screensFor({ ...RACE, day: TODAY }, TODAY), ["week", "year", "last", "race"]);
  assert.deepEqual(screensFor({ ...RACE, day: TODAY - 1 }, TODAY), ["week", "year", "last"]);

  const screens = screensFor(RACE, TODAY);
  assert.deepEqual([0, 3, 4, -1, -5].map((i) => screenAt(i, screens)), ["week", "race", "week", "race", "race"]);

  const shown = frame(stats({ index: 3 }), { ...context, race: RACE }).elements;
  assert.equal((shown.find((el) => el.id === "big") as TextElement).text, "134");
  // The race gone, index 3 is the week again.
  const gone = frame(stats({ index: 3 }), { ...context, race: { ...RACE, day: TODAY - 1 } }).elements;
  assert.equal(backText(gone, "b_title"), "THIS WEEK");
});

test("rotating: 8 s a screen, the last activity long enough for its three pages", () => {
  assert.equal(frame(stats(), context).msUntilRotate, Infinity);
  assert.equal(frame(stats({ rotate: true }), context).msUntilRotate, ROTATE_MS);
  assert.equal(frame(stats({ rotate: true, shownAt: NOW - 3000 }), context).msUntilRotate, 5000);
  assert.equal(frame(stats({ rotate: true, index: 2 }), context).msUntilRotate, 9000);
  assert.equal(frame(stats({ rotate: true, view: "confirm" }), context).msUntilRotate, Infinity);
});

test("the confirmation and the unlinking", () => {
  const front = (state: State) =>
    frame(state, context)
      .elements.filter((el): el is TextElement => el.display === "front" && el.type === "text")
      .map((el) => el.text);
  assert.deepEqual(front(stats({ view: "confirm" })), ["UNLINK?", "BUTTON: YES"]);
  assert.deepEqual(front(stats({ view: "confirm", unlinkFailed: true })), ["UNLINK?", "NO REPLY. RETRY?"]);
  assert.deepEqual(front(stats({ view: "unlinking" })), ["UNLINKING"]);
});
