// How figures read on the bar. Metric units. Pure.

import { weekday } from "./calendar.ts";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * A distance in kilometres, short enough for the big digits: one decimal under 100 ("23.4"),
 * whole kilometres under 10,000 ("1235"), then thousands ("12.3K", "123K").
 */
export function formatKm(km: number): string {
  const tenths = Math.round(Math.max(0, km) * 10) / 10;
  if (tenths === 0) return "0";
  if (tenths < 100) return tenths.toFixed(1);
  const whole = Math.round(tenths);
  if (whole < 10_000) return String(whole);
  const thousands = Math.round(whole / 100) / 10;
  return thousands < 100 ? `${thousands.toFixed(1)}K` : `${Math.round(whole / 1000)}K`;
}

/** A running pace, minutes and seconds per kilometre: "5:06", "12:40". Null without a pace. */
export function formatPace(secondsPerKm: number | null): string | null {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return null;
  const seconds = Math.round(secondsPerKm);
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
}

/** A riding speed in km/h, one decimal: "28.4". Null when there is no moving time. */
export function formatSpeed(km: number, movingSeconds: number): string | null {
  if (movingSeconds <= 0 || km <= 0) return null;
  return (Math.round((km * 36_000) / movingSeconds) / 10).toFixed(1);
}

/** Climbing, in whole metres: "+85". */
export function formatElevation(metres: number): string {
  return `+${Math.max(0, Math.round(metres))}`;
}

/** A moving time: "52 min", "2h14". */
export function formatMoving(seconds: number): string {
  const minutes = Math.round(Math.max(0, seconds) / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h${pad(minutes % 60)}`;
}

const WEEKDAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/**
 * When an activity was, from the longest way to say it to the shortest: "YESTERDAY" then "WED",
 * "TUE", "26 NOV". A date after today (a clock behind) reads as today.
 */
export function relativeDay(day: number, today: number): string[] {
  const ago = today - day;
  if (ago <= 0) return ["TODAY"];
  if (ago === 1) return ["YESTERDAY", WEEKDAYS[weekday(day)]!];
  if (ago < 7) return [WEEKDAYS[weekday(day)]!];
  const date = new Date(day * 86_400_000);
  return [`${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`];
}

/**
 * When a workout still ahead is: "TODAY", "TMRW", a weekday within the week, then "25 DEC". A date
 * already past (a summary from yesterday) reads as today.
 */
export function aheadDay(day: number, today: number): string {
  const ahead = day - today;
  if (ahead <= 0) return "TODAY";
  if (ahead === 1) return "TMRW";
  if (ahead < 7) return WEEKDAYS[weekday(day)]!;
  const date = new Date(day * 86_400_000);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** "1 activity", "3 activities". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** A long moving time for the big digits, with its unit: "45" min, "7.5" h, "142" h. */
export function formatHours(seconds: number): { value: string; unit: string } {
  const minutes = Math.round(Math.max(0, seconds) / 60);
  if (minutes < 60) return { value: String(minutes), unit: "min" };
  const hours = minutes / 60;
  return { value: hours < 10 ? (Math.round(hours * 10) / 10).toFixed(1) : String(Math.round(hours)), unit: "h" };
}
