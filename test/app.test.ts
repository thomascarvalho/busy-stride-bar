import assert from "node:assert/strict";
import { test } from "node:test";
import type { DisplayElement, TextElement } from "../shared/device.ts";
import { dayNumber } from "../src/calendar.ts";
import { demoSummary } from "../src/demo.ts";
import { boot, type State } from "../src/machine.ts";
import { frame, statusLine, updatedLine } from "../src/screens/app.ts";
import { DEFAULT_GOALS } from "../src/summary.ts";

const TODAY = dayNumber("2026-11-28")!;
const NOW = Date.UTC(2026, 10, 28, 9, 42);
const SUMMARY = demoSummary(TODAY);
const TOKEN = "e".repeat(43);
const context = { now: NOW, today: TODAY, offsetMinutes: 60, address: "stridebar.example.workers.dev", goals: DEFAULT_GOALS };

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
  assert.equal(backText(elements, "b_help1"), "Updated 10:41");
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
