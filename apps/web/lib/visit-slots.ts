/**
 * Finding a time for a visit, and laying visits out on a month calendar.
 *
 * The suggestion is the first free slot inside the pro's own working hours that
 * does not overlap a visit they already have. It is only a suggestion: the pro
 * sees it filled in and confirms it, so the customer is never told a time the
 * pro has not looked at. Free of browser code so it can be tested directly.
 */

import { defaultWeek, windowFor, type AvailabilityWindow } from "./fixit-availability.ts";

export const DEFAULT_VISIT_MINUTES = 60;
const STEP_MINUTES = 30;
const LEAD_MINUTES = 60;
const HORIZON_DAYS = 21;

export interface BookedVisit {
  scheduled_for: string;
  status: string;
}

function startsOf(visits: BookedVisit[]): number[] {
  return visits
    .filter((visit) => visit.status === "scheduled")
    .map((visit) => new Date(visit.scheduled_for).getTime())
    .filter((time) => !Number.isNaN(time));
}

/**
 * The next free visit time, or null when nothing is free in the next three
 * weeks. A pro who has saved no hours is treated as working the default week,
 * so the suggestion is still useful on their first day.
 */
export function suggestVisitSlot(
  windows: AvailabilityWindow[],
  visits: BookedVisit[],
  from: Date,
  durationMinutes: number = DEFAULT_VISIT_MINUTES,
): Date | null {
  const week = windows.length > 0 ? windows : defaultWeek();
  const booked = startsOf(visits);
  const duration = durationMinutes * 60_000;

  const first = new Date(from.getTime() + LEAD_MINUTES * 60_000);
  first.setSeconds(0, 0);
  first.setMinutes(Math.ceil(first.getMinutes() / STEP_MINUTES) * STEP_MINUTES);

  for (let day = 0; day <= HORIZON_DAYS; day += 1) {
    const date = new Date(first);
    date.setDate(first.getDate() + day);
    const window = windowFor(week, date.getDay());
    if (!window) continue;
    const dayStart = new Date(date);
    dayStart.setHours(Math.floor(window.startMinute / 60), window.startMinute % 60, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setHours(Math.floor(window.endMinute / 60), window.endMinute % 60, 0, 0);
    const from0 = day === 0 ? Math.max(first.getTime(), dayStart.getTime()) : dayStart.getTime();
    for (let at = from0; at + duration <= dayEnd.getTime(); at += STEP_MINUTES * 60_000) {
      const clash = booked.some((start) => at < start + duration && start < at + duration);
      if (!clash) return new Date(at);
    }
  }
  return null;
}

/** The value a datetime-local input expects, in the viewer's own time. */
export function toDateTimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
}

export interface CalendarDay<T> {
  date: Date;
  inMonth: boolean;
  key: string;
  items: T[];
}

export function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * A month as whole weeks starting on Sunday, each day holding the visits that
 * fall on it, earliest first. Cancelled visits are left off the grid.
 */
export function monthGrid<T extends { scheduled_for: string; status: string }>(
  year: number,
  month: number,
  visits: T[],
): Array<Array<CalendarDay<T>>> {
  const byDay = new Map<string, T[]>();
  for (const visit of visits) {
    if (visit.status === "cancelled") continue;
    const when = new Date(visit.scheduled_for);
    if (Number.isNaN(when.getTime())) continue;
    const key = dayKey(when);
    byDay.set(key, [...(byDay.get(key) ?? []), visit]);
  }
  for (const list of byDay.values()) {
    list.sort((a, b) => new Date(a.scheduled_for).getTime() - new Date(b.scheduled_for).getTime());
  }
  const firstOfMonth = new Date(year, month, 1);
  const start = new Date(year, month, 1 - firstOfMonth.getDay());
  const weeks: Array<Array<CalendarDay<T>>> = [];
  for (let w = 0; w < 6; w += 1) {
    const week: Array<CalendarDay<T>> = [];
    for (let d = 0; d < 7; d += 1) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d);
      const key = dayKey(date);
      week.push({ date, inMonth: date.getMonth() === month, key, items: byDay.get(key) ?? [] });
    }
    if (w >= 4 && week.every((day) => !day.inMonth)) break;
    weeks.push(week);
  }
  return weeks;
}
