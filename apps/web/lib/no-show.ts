// When a missed visit can be reported, and the words for it. No database here,
// so Node can test it. The database applies the same limits.

const HOUR = 3_600_000;

/** From an hour after the booked time, for 14 days, unless it was cancelled. */
export function canReportNoShow(visit: { scheduled_for: string; status: string }, now: Date): boolean {
  if (visit.status === "cancelled") return false;
  const since = now.getTime() - Date.parse(visit.scheduled_for);
  return since >= HOUR && since <= 14 * 24 * HOUR;
}

export function noShowForCustomer(status: string): string {
  if (status === "confirmed") return "FixIt confirmed your pro did not show up.";
  if (status === "dismissed") return "FixIt looked into your report and did not record a no-show.";
  return "You reported a no-show. FixIt is checking.";
}
