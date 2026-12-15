// Sends frames to the device: only the elements that differ from what is on screen, and never
// more than the device can work through.

import type { DisplayElement } from "@shared/device";

/** Where frames go. Both calls return at once; the painter is told when the device answers through `settled`. */
export interface Screen {
  draw(elements: DisplayElement[]): void;
  clear(ids: string[]): void;
}

export class Painter {
  private readonly screen: Screen;
  /** What the device was last sent for each id, serialized. */
  private shown = new Map<string, string>();
  /** `shown` before the last frame went out: what the device had if that frame is refused. */
  private before = new Map<string, string>();
  /** Requests sent and not answered yet. */
  private inFlight = 0;
  /** The newest frame asked for while the device was busy. */
  private held: DisplayElement[] | undefined;
  private stopped = false;

  constructor(screen: Screen) {
    this.screen = screen;
  }

  /** Whether the device is still working on an earlier frame. */
  busy(): boolean {
    return this.inFlight > 0;
  }

  /**
   * Puts `elements` on screen: the whole frame as it should look, not a delta.
   *
   * The device answers one request at a time and takes its time, so queueing frames would only
   * make every one of them later. While it is busy the newest frame is held and the ones in
   * between are dropped.
   */
  paint(elements: DisplayElement[]): void {
    if (this.stopped) return;

    if (this.inFlight > 0) {
      this.held = elements;
      return;
    }

    const next = new Map<string, string>();
    const changed: DisplayElement[] = [];

    for (const element of elements) {
      const serialized = JSON.stringify(element);
      if (this.shown.get(element.id) !== serialized) changed.push(element);
      next.set(element.id, serialized);
    }

    const stale: string[] = [];
    this.shown.forEach((_, id) => {
      if (!next.has(id)) stale.push(id);
    });

    this.before = this.shown;
    this.shown = next;

    // Both at once: neither names an element the other does. The clear goes first, so an element
    // that left the frame is not seen for a moment next to the ones that replace it.
    if (stale.length > 0) {
      this.inFlight++;
      this.screen.clear(stale);
    }
    if (changed.length > 0) {
      this.inFlight++;
      this.screen.draw(changed);
    }
  }

  /**
   * To be called once for every `draw` and `clear` the screen was handed, when the device answered.
   *
   * After a failure the screen is in an unknown state: the next frame is sent in full, and every
   * element of the last two frames it lacks is cleared, in case the device still shows it. It is
   * not sent from here, so a device in trouble is not hammered; when to try again is up to the
   * caller.
   */
  settled(failed: boolean): void {
    if (this.inFlight > 0) this.inFlight--;

    if (failed) {
      const unknown = new Map<string, string>();
      this.before.forEach((_, id) => unknown.set(id, ""));
      this.shown.forEach((_, id) => unknown.set(id, ""));
      this.shown = unknown;
      this.before = unknown;
      this.held = undefined;
    }

    if (this.stopped || this.inFlight > 0 || this.held === undefined) return;

    const frame = this.held;
    this.held = undefined;
    this.paint(frame);
  }

  /**
   * Tells the painter the device may have dropped what it was showing. The next frame is sent in
   * full, and elements that are no longer part of it are still cleared, in case they survived.
   */
  invalidate(): void {
    this.shown.forEach((_, id) => this.shown.set(id, ""));
  }

  /** Nothing is sent from now on, including a frame that was being held. */
  stop(): void {
    this.stopped = true;
    this.held = undefined;
  }
}

/**
 * What the device answers when a draw's priority is too low: a Draw tool status (priority 55 since
 * firmware 1.6.2) or a BUSY or CUSTOM session holds the display.
 */
export const HELD = "HTTP 409";

/**
 * How long after a refused draw the frame is sent again: a second for a device in trouble; for a
 * held display, 5 s, then twice as long each time it is still held, up to a minute.
 */
export function retryDelay(error: string, heldInARow: number): number {
  if (error !== HELD) return 1000;
  return Math.min(60_000, 5000 * 2 ** Math.max(0, heldInARow - 1));
}
