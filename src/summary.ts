// The summary the backend serves on GET /bar/summary, as the app keeps it.

/**
 * The fields after `ytd`'s `count` came later: a summary the backend cached before them, or one
 * stored by an older version of the app, lacks them, and the screens that need them are skipped.
 */
export interface Summary {
  v: 1;
  updated_at: string;
  week: { km: number; count: number; elev_m: number; moving_s: number };
  /** Kilometres of each day of the week, Monday first. */
  days?: number[];
  /** Kilometres of the last 12 weeks, the oldest first, the current one last. */
  weeks?: number[];
  /** Weeks in a row with an activity; `more` when it goes back further than the backend looked. */
  streak?: { weeks: number; more: boolean };
  month?: { km: number; count: number; elev_m?: number; moving_s?: number };
  /** Kilometres of each day of the month, the 1st first. */
  month_days?: number[];
  /** Kilometres of each month of the year, January first. */
  months?: number[];
  ytd: { km: number; count: number; elev_m?: number; moving_s?: number; longest_km?: number; longest_date?: string | null };
  /** Null until the athlete has an activity of the chosen sport. */
  last: LastActivity | null;
  /** The athlete's Runna training plan, when they gave the backend their Runna calendar. */
  plan?: Plan;
}

/** A workout of the plan, as Runna names it. */
export interface PlanWorkout {
  /** Its local date, YYYY-MM-DD. */
  date: string;
  /** The plan's week it belongs to. */
  week: number;
  /** Runna's kind of workout: "EASY_RUN", "LONG_RUN", "INTERVALS", "LEGS_AND_CORE"... */
  type: string;
  km: number | null;
  /** Runna's estimate. */
  duration_s: number | null;
}

export interface Plan {
  /** The first workout still ahead, today's included. */
  next: PlanWorkout | null;
  /** The plan's race, and the days left until it. */
  race: { date: string; km: number | null; days: number } | null;
  week: { index: number; total: number } | null;
  /** Plan workouts done, out of all of them. */
  progress: { done: number; total: number };
}

export interface LastActivity {
  id: string;
  /** Strava's sport type: "Run", "TrailRun", "Ride", "GravelRide"... */
  sport: string;
  km: number;
  moving_s: number;
  /** Null when the distance is 0. */
  pace_s_per_km: number | null;
  elev_m: number;
  /** The activity's local date, YYYY-MM-DD. */
  date: string;
  /** Personal records set, Strava achievements, kudos received. */
  pr_count?: number;
  achievements?: number;
  kudos?: number;
}

const RIDES = ["Ride", "GravelRide", "MountainBikeRide", "VirtualRide", "EBikeRide"];

/** Rides are told by their speed, everything else by its pace. */
export function isRide(sport: string): boolean {
  return RIDES.includes(sport);
}

/** The goals the screens draw towards; 0 for none. */
export interface Goals {
  weeklyKm: number;
  yearlyKm: number;
}

export const DEFAULT_GOALS: Goals = { weeklyKm: 0, yearlyKm: 0 };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * A summary from the backend or from storage, keeping only the fields the screens use. Null when
 * a field the app needs is missing or of the wrong type.
 */
export function readSummary(raw: unknown): Summary | null {
  if (!isObject(raw) || raw.v !== 1) return null;
  const { week, ytd, last } = raw;
  if (!isObject(week) || !isNumber(week.km) || !isNumber(week.count) || !isNumber(week.elev_m) || !isNumber(week.moving_s)) return null;
  if (!isObject(ytd) || !isNumber(ytd.km) || !isNumber(ytd.count)) return null;

  let activity: LastActivity | null = null;
  if (last !== null && last !== undefined) {
    if (!isObject(last) || typeof last.id !== "string" || typeof last.sport !== "string" || typeof last.date !== "string") return null;
    if (!isNumber(last.km) || !isNumber(last.moving_s) || !isNumber(last.elev_m)) return null;
    const pace = isNumber(last.pace_s_per_km) ? last.pace_s_per_km : null;
    activity = { id: last.id, sport: last.sport, km: last.km, moving_s: last.moving_s, pace_s_per_km: pace, elev_m: last.elev_m, date: last.date };
    if (isCount(last.pr_count)) activity.pr_count = last.pr_count;
    if (isCount(last.achievements)) activity.achievements = last.achievements;
    if (isCount(last.kudos)) activity.kudos = last.kudos;
  }

  const summary: Summary = {
    v: 1,
    updated_at: typeof raw.updated_at === "string" ? raw.updated_at : "",
    week: { km: week.km, count: week.count, elev_m: week.elev_m, moving_s: week.moving_s },
    ytd: { km: ytd.km, count: ytd.count },
    last: activity,
  };

  // The later fields, each kept only if it is whole and well formed.
  const days = numbers(raw.days, 7);
  if (days !== null) summary.days = days;
  const weeks = numbers(raw.weeks, 12);
  if (weeks !== null) summary.weeks = weeks;
  const monthDays = [28, 29, 30, 31].map((n) => numbers(raw.month_days, n)).find((list) => list !== null) ?? null;
  if (monthDays !== null) summary.month_days = monthDays;
  const months = numbers(raw.months, 12);
  if (months !== null) summary.months = months;
  const { streak, month } = raw;
  if (isObject(streak) && isCount(streak.weeks) && typeof streak.more === "boolean") summary.streak = { weeks: streak.weeks, more: streak.more };
  if (isObject(month) && isNumber(month.km) && isCount(month.count)) {
    summary.month = { km: month.km, count: month.count };
    if (isNumber(month.elev_m)) summary.month.elev_m = month.elev_m;
    if (isNumber(month.moving_s)) summary.month.moving_s = month.moving_s;
  }
  if (isNumber(ytd.moving_s)) summary.ytd.moving_s = ytd.moving_s;
  if (isNumber(ytd.elev_m)) summary.ytd.elev_m = ytd.elev_m;
  const plan = readPlan(raw.plan);
  if (plan !== null) summary.plan = plan;
  if (isNumber(ytd.longest_km)) {
    summary.ytd.longest_km = ytd.longest_km;
    summary.ytd.longest_date = typeof ytd.longest_date === "string" ? ytd.longest_date : null;
  }
  return summary;
}

const isCount = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value >= 0;
const isNumberOrNull = (value: unknown): value is number | null => value === null || (isNumber(value) && value >= 0);

/** The plan, whole and well formed, or null: the plan's screens are then skipped, the rest of the summary kept. */
function readPlan(raw: unknown): Plan | null {
  if (!isObject(raw)) return null;
  const { next, race, week, progress } = raw;
  if (!isObject(progress) || !isCount(progress.done) || !isCount(progress.total)) return null;

  let workout: PlanWorkout | null = null;
  if (next !== null) {
    if (!isObject(next) || typeof next.date !== "string" || !isCount(next.week) || typeof next.type !== "string") return null;
    if (!isNumberOrNull(next.km) || !isNumberOrNull(next.duration_s)) return null;
    workout = { date: next.date, week: next.week, type: next.type, km: next.km, duration_s: next.duration_s };
  }
  let ahead: Plan["race"] = null;
  if (race !== null) {
    if (!isObject(race) || typeof race.date !== "string" || !isNumberOrNull(race.km) || !isCount(race.days)) return null;
    ahead = { date: race.date, km: race.km, days: race.days };
  }
  let weeks: Plan["week"] = null;
  if (week !== null) {
    if (!isObject(week) || !isCount(week.index) || !isCount(week.total)) return null;
    weeks = { index: week.index, total: week.total };
  }
  return { next: workout, race: ahead, week: weeks, progress: { done: progress.done, total: progress.total } };
}

/** An array of exactly `length` finite numbers, or null. */
function numbers(value: unknown, length: number): number[] | null {
  if (!Array.isArray(value) || value.length !== length || !value.every(isNumber)) return null;
  return value.map((n) => Math.max(0, n));
}
