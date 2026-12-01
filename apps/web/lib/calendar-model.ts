// The landlord calendar's rules: what goes on which day, and what is overdue.
// No database here, so Node can test it. Days are "YYYY-MM-DD" in local time.

export interface CalendarRepair {
  id: string;
  title: string;
  status: string;
  preferred_date: string | null;
  quote_request_id: string | null;
}

export interface CalendarVisit {
  id: string;
  quote_request_id: string;
  scheduled_for: string;
  status: string;
  provider_name: string | null;
}

export interface CalendarEvent {
  key: string;
  day: string;
  /** "visit" is a booked time; "wanted" is the date asked for, with no visit yet. */
  kind: "visit" | "wanted";
  repairId: string;
  title: string;
  /** Only visits have a time. */
  time: string | null;
  provider: string | null;
  done: boolean;
}

export function dayKey(date: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function fromDayKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(key: string, days: number): string {
  const date = fromDayKey(key);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/** The first of the month, a number of months away. */
export function addMonths(key: string, months: number): string {
  const date = fromDayKey(key);
  return dayKey(new Date(date.getFullYear(), date.getMonth() + months, 1));
}

/** The Sunday-to-Saturday week that holds the day. */
export function weekOf(key: string): string[] {
  const start = addDays(key, -fromDayKey(key).getDay());
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

/** Whole weeks covering the month, so the grid has no gaps. */
export function monthGrid(key: string): string[] {
  const date = fromDayKey(key);
  const first = dayKey(new Date(date.getFullYear(), date.getMonth(), 1));
  const last = dayKey(new Date(date.getFullYear(), date.getMonth() + 1, 0));
  const days: string[] = [];
  for (let day = weekOf(first)[0]; day <= weekOf(last)[6]; day = addDays(day, 1)) days.push(day);
  return days;
}

/**
 * Booked visits, plus the wanted date of repairs that have no visit yet.
 * Cancelled repairs and cancelled visits are left off.
 */
export function calendarEvents(repairs: CalendarRepair[], visits: CalendarVisit[]): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const repair of repairs) {
    if (repair.status === "cancelled") continue;
    const mine = visits.filter((visit) => visit.quote_request_id === repair.quote_request_id && visit.status !== "cancelled");
    for (const visit of mine) {
      const at = new Date(visit.scheduled_for);
      events.push({
        key: `visit-${visit.id}`,
        day: dayKey(at),
        kind: "visit",
        repairId: repair.id,
        title: repair.title,
        time: at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
        provider: visit.provider_name,
        done: visit.status === "completed" || repair.status === "completed",
      });
    }
    if (mine.length === 0 && repair.preferred_date) {
      events.push({
        key: `wanted-${repair.id}`,
        day: repair.preferred_date,
        kind: "wanted",
        repairId: repair.id,
        title: repair.title,
        time: null,
        provider: null,
        done: repair.status === "completed",
      });
    }
  }
  return events.sort((a, b) => a.day.localeCompare(b.day) || (a.time === null ? 1 : 0) - (b.time === null ? 1 : 0) || a.key.localeCompare(b.key));
}

/** Not finished, and its latest date has passed. One line per repair, oldest first. */
export function overdue(events: CalendarEvent[], today: string): CalendarEvent[] {
  const latest = new Map<string, CalendarEvent>();
  for (const event of events) {
    const seen = latest.get(event.repairId);
    if (!seen || event.day > seen.day) latest.set(event.repairId, event);
  }
  return [...latest.values()].filter((event) => !event.done && event.day < today).sort((a, b) => a.day.localeCompare(b.day));
}
