// Calendar days, as whole numbers of days since 1970-01-01. Pure.

const DAY_MS = 86_400_000;

/** The day a `YYYY-MM-DD` date names, or null when it is not a real date. */
export function dayNumber(date: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const ms = Date.UTC(year, month, day);
  const check = new Date(ms);
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month || check.getUTCDate() !== day) return null;
  return Math.round(ms / DAY_MS);
}

/** The `YYYY-MM-DD` date of a day. */
export function dateOf(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** Today, where the bar is: `offsetMinutes` east of UTC (60 in Paris in winter). */
export function localDay(nowMs: number, offsetMinutes: number): number {
  return Math.floor((nowMs + offsetMinutes * 60_000) / DAY_MS);
}

/** 0 for Monday to 6 for Sunday. 1970-01-01 was a Thursday. */
export function weekday(day: number): number {
  return (((day + 3) % 7) + 7) % 7;
}

/** How far into its year a day is: 0 on January 1st, and the length of that year. */
export function yearProgress(day: number): { elapsed: number; length: number } {
  const year = new Date(day * DAY_MS).getUTCFullYear();
  const first = Math.round(Date.UTC(year, 0, 1) / DAY_MS);
  const next = Math.round(Date.UTC(year + 1, 0, 1) / DAY_MS);
  return { elapsed: day - first, length: next - first };
}

/** The UTC offset of an ISO 8601 timestamp, in minutes east of UTC: 60 for "...+01:00", 0 for "...Z". Null without one. */
export function offsetOf(timestamp: string): number | null {
  if (/Z$/i.test(timestamp)) return 0;
  const match = /([+-])(\d{2}):?(\d{2})$/.exec(timestamp);
  if (match === null || !/T/.test(timestamp)) return null;
  const minutes = Number(match[2]) * 60 + Number(match[3]);
  return match[1] === "-" ? -minutes : minutes;
}
