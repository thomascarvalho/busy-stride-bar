import { audioPlay, audioStop, displayClear, displayDraw, getAppSettings, getTime, getWifiConnected } from "@shared/device";
import { call, type Fetch } from "./api.ts";
import manifest from "./appmeta/manifest.json";
import { localDay, offsetOf } from "./calendar.ts";
import { BASE_URL, PAIR_ADDRESS } from "./config.ts";
import { demoBackend } from "./demo.ts";
import { toAction } from "./input.ts";
import { boot, step, wakeAt, type Cue, type Event, type Request, type State } from "./machine.ts";
import { Painter } from "./painter.ts";
import { frame } from "./screens/app.ts";
import { DEFAULTS, readSettings, SETTINGS_VERSION, type Settings } from "./settings.ts";
import { StoredValue } from "./storage.ts";

const APP = manifest.id;

/** What the device answers when asked to clear elements it is not showing, or to stop a sound when none plays. */
const ALREADY_GONE = "HTTP 400";
const NOTHING_PLAYING = "HTTP 410";

const SOUNDS: Record<Cue, string> = { new_activity: "sounds/activity.snd" };

/** How long after a draw the device did not take the frame is sent again. */
const RETRY_MS = 1000;

/**
 * Added to every wait: the bar's clock moves in steps of about 4 ms, so a timer that fires right on
 * a change could still read the time just before it.
 */
const CLOCK_STEP_MS = 4;
/** No timer shorter than this. */
const MIN_TIMER_MS = 10;

/**
 * Minutes east of UTC where the bar is. A first guess from the runtime, then the bar's own clock
 * (GET /api/time), which knows the time zone set on the bar.
 */
let offsetMinutes = -new Date().getTimezoneOffset();
const today = () => localDay(Date.now(), offsetMinutes);

const backend: Fetch = BASE_URL === "demo" ? demoBackend(Date.now, today) : (fetch as unknown as Fetch);

const storedValue = new StoredValue(typeof localStorage === "undefined" ? undefined : localStorage);
let state: State = boot(storedValue.load(), Date.now());

/** Read once at startup; a change takes effect when the app is restarted. */
let settings: Settings = DEFAULTS;

let stopped = false;
/** The moment the frame on screen was drawn for: the next wait is counted from it, not from when the draw went out. */
let drawnAt = Date.now();
/** How long after `drawnAt` the picture changes by itself. */
let changesIn = Infinity;
/** How long after `drawnAt` the next screen is due, while rotating. */
let rotatesIn = Infinity;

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
  const shown = frame(state, {
    now,
    today: localDay(now, offsetMinutes),
    offsetMinutes,
    address: PAIR_ADDRESS,
    goals: { weeklyKm: settings.weeklyGoalKm, yearlyKm: settings.yearlyGoalKm },
    race: settings.raceDay === null ? null : { name: settings.raceName, day: settings.raceDay },
    sport: settings.sport,
  });
  changesIn = shown.msUntilChange;
  rotatesIn = shown.msUntilRotate;
  painter.paint(shown.elements);
  schedule();
}

function clearTick(): void {
  if (tickTimer !== undefined) clearTimeout(tickTimer);
  tickTimer = undefined;
}

/** Arms the one timer: the next moment the picture changes, or the machine has something to do. */
function schedule(): void {
  clearTick();
  if (stopped) return;

  const now = Date.now();
  const rotateAt = drawnAt + rotatesIn;
  const at = Math.min(drawnAt + changesIn, wakeAt(state), rotateAt);
  if (!Number.isFinite(at)) return;

  tickTimer = setTimeout(
    () => {
      tickTimer = undefined;
      send(Date.now() >= rotateAt ? { type: "rotate" } : { type: "tick" });
    },
    Math.max(MIN_TIMER_MS, at - now + CLOCK_STEP_MS),
  );
}

/** Runs an event through the machine, then does what it asks: a request, a save, a new frame. */
function send(event: Event): void {
  if (stopped) return;
  const now = Date.now();
  const result = step(state, event, now);
  state = result.state;

  if (result.save !== null) {
    const error = storedValue.save(result.save);
    if (error !== undefined) report("saving", error);
  }
  if (result.send !== null) request(result.send);
  if (result.cue !== null) play(result.cue);
  paint(now);
}

function play(cue: Cue): void {
  console.info(`${APP}: ${cue}${settings.sound ? "" : ", sound off"}`);
  if (!settings.sound) return;
  audioPlay(APP, SOUNDS[cue], (error) => {
    if (error !== undefined) report(`sound ${cue}`, error);
  });
}

function request(what: Request): void {
  if (what === "wifi") {
    getWifiConnected().then(
      (connected) => send({ type: "wifi", connected }),
      (error: unknown) => {
        report("wifi status", error);
        send({ type: "wifi", connected: null });
      },
    );
    return;
  }
  const token = what === "summary" || what === "unlink" ? state.token : what === "status" ? (state.pairing?.token ?? null) : null;
  void call(backend, BASE_URL, what, token, settings.sport).then((reply) => {
    if (reply.type === "failed") console.info(`${APP}: ${what} failed: ${reply.reason}`);
    send({ type: "reply", call: what, reply });
  });
}

/**
 * Stops the app: clears every timer and both displays, and detaches the input handler. A request
 * on its way is not waited for: the runtime keeps the app alive until it settles, and its reply is
 * dropped. The unbind waits for a timer: it is the last handle, and this is called from inside the
 * input handler.
 */
function stop(): void {
  if (stopped) return;
  stopped = true;

  clearTick();
  if (retryTimer !== undefined) clearTimeout(retryTimer);
  retryTimer = undefined;
  painter.stop();
  audioStop(APP, (error) => {
    if (error !== undefined && error !== NOTHING_PLAYING) report("stopping the sound", error);
  });
  displayClear(APP, undefined, (error) => {
    if (error !== undefined) report("clear on exit", error);
  });

  const unbind = unbindInput;
  unbindInput = undefined;
  if (unbind !== undefined) setTimeout(unbind, 0);
}

/** Reads the settings document. A failure or a version mismatch falls back to the defaults, so the app still runs. */
async function loadSettings(): Promise<void> {
  try {
    const { version, values } = await getAppSettings(APP);
    if (version !== SETTINGS_VERSION) {
      console.info(`${APP}: settings version ${version} != ${SETTINGS_VERSION}, using defaults`);
      return;
    }
    settings = readSettings(values);
  } catch (error) {
    report("settings unavailable, using defaults", error);
  }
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
    if (action.type === "wheel") send(action);
    if (action.type === "ok") send({ type: "refresh" });
    if (action.type === "ok_long") send({ type: "unlink" });
    if (action.type === "start") send({ type: "start" });
  });

  // Nothing starts before the settings are in: a chime must not sneak out while the sound is off.
  void loadSettings().then(() => {
    if (stopped) return;
    state = { ...state, rotate: settings.autoRotate };
    send({ type: "tick" });
  });
  void loadOffset();
}

main();
