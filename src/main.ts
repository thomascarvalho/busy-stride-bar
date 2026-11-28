import { displayClear, displayDraw, getTime } from "@shared/device";
import manifest from "./appmeta/manifest.json";
import { localDay, offsetOf } from "./calendar.ts";
import { PAIR_ADDRESS } from "./config.ts";
import { toAction } from "./input.ts";
import { Painter } from "./painter.ts";
import { SHOWCASE, showcaseFrame } from "./screens/showcase.ts";

const APP = manifest.id;

/** What the device answers when asked to clear elements it is not showing. */
const ALREADY_GONE = "HTTP 400";

/** How long after a draw the device did not take the frame is sent again. */
const RETRY_MS = 1000;

/**
 * Added to every wait: the bar's clock moves in steps of about 4 ms, so a timer that fires right on
 * a change could still read the time just before it.
 */
const CLOCK_STEP_MS = 4;
/** No timer shorter than this. */
const MIN_TIMER_MS = 10;

/** Which screen of the showcase is up, and since when. */
let index = 0;
let shownAt = Date.now();

/**
 * Minutes east of UTC where the bar is. A first guess from the runtime, then the bar's own clock
 * (GET /api/time), which knows the time zone set on the bar.
 */
let offsetMinutes = -new Date().getTimezoneOffset();

let stopped = false;
/** The moment the frame on screen was drawn for: the next wait is counted from it, not from when the draw went out. */
let drawnAt = Date.now();
/** How long after `drawnAt` the picture changes by itself. */
let changesIn = Infinity;

let tickTimer: ReturnType<typeof setTimeout> | undefined;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let unbindInput: BusyUnbind | undefined;

function report(what: string, error: unknown): void {
  console.error(`${APP}: ${what}: ${error instanceof Error ? error.message : String(error)}`);
}

const painter = new Painter({
  draw(elements) {
    displayDraw(APP, elements, (error) => settled("draw", error));
  },
  clear(ids) {
    // A 400 on a clear means the device no longer has those elements, which is what was asked for.
    displayClear(APP, ids, (error) => settled("clear", error === ALREADY_GONE ? undefined : error));
  },
});

function settled(what: string, error: string | undefined): void {
  if (error !== undefined) report(what, error);
  painter.settled(error !== undefined);
  if (stopped || error === undefined || retryTimer !== undefined) return;

  // Not right away: a device in trouble gets a moment before the frame is sent again.
  retryTimer = setTimeout(() => {
    retryTimer = undefined;
    paint(Date.now());
  }, RETRY_MS);
}

function paint(now: number): void {
  if (stopped) return;
  drawnAt = now;
  const shown = showcaseFrame(SHOWCASE[index]!, localDay(now, offsetMinutes), now - shownAt, PAIR_ADDRESS);
  changesIn = shown.msUntilChange;
  painter.paint(shown.elements);
  schedule();
}

function clearTick(): void {
  if (tickTimer !== undefined) clearTimeout(tickTimer);
  tickTimer = undefined;
}

/** Arms the one timer: the next moment the picture changes by itself. Still screens need none. */
function schedule(): void {
  clearTick();
  if (stopped || !Number.isFinite(changesIn)) return;

  const left = changesIn - (Date.now() - drawnAt) + CLOCK_STEP_MS;
  tickTimer = setTimeout(() => {
    tickTimer = undefined;
    paint(Date.now());
  }, Math.max(MIN_TIMER_MS, left));
}

/**
 * Stops the app: clears every timer and both displays, and detaches the input handler. The
 * requests are not waited for: the runtime keeps the app alive until they settle. The unbind waits
 * for a timer: it is the last handle, and this is called from inside the input handler.
 */
function stop(): void {
  if (stopped) return;
  stopped = true;

  clearTick();
  if (retryTimer !== undefined) clearTimeout(retryTimer);
  retryTimer = undefined;
  painter.stop();
  displayClear(APP, undefined, (error) => {
    if (error !== undefined) report("clear on exit", error);
  });

  const unbind = unbindInput;
  unbindInput = undefined;
  if (unbind !== undefined) setTimeout(unbind, 0);
}

/** Reads the bar's time zone. Without it the runtime's guess stays. */
async function loadOffset(): Promise<void> {
  try {
    const offset = offsetOf(await getTime());
    if (offset === null || stopped || offset === offsetMinutes) return;
    console.info(`${APP}: UTC offset ${offset} min, the runtime said ${offsetMinutes}`);
    offsetMinutes = offset;
    paint(Date.now());
  } catch (error) {
    report("bar time unavailable", error);
  }
}

/** Entry point, called at the end of the file: the device runs this script once and starts nothing by itself. */
function main(): void {
  unbindInput = listen("input", (event) => {
    if (stopped) return;
    const action = toAction(event);
    if (action === null) return;

    if (action.type === "back") {
      stop();
      return;
    }
    if (action.type !== "wheel") return;

    index = (index + action.step + SHOWCASE.length) % SHOWCASE.length;
    shownAt = Date.now();
    paint(shownAt);
  });

  paint(Date.now());
  void loadOffset();
}

main();
