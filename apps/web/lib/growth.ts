/**
 * How a pro's business is moving, worked out from their own quotes.
 *
 * "Booked" means prices customers accepted, not money received: FixIt does not
 * take the customer's payment. A quote the customer later moved away from is no
 * longer accepted, so it stops counting, and the numbers stay true. Free of
 * imports so the arithmetic can be tested directly.
 */

export interface GrowthQuote {
  status: string;
  amount_cents: number;
  created_at: string;
  responded_at: string | null;
}

export interface MonthTotal {
  /** First day of the month, local time. */
  start: Date;
  label: string;
  cents: number;
  count: number;
}

export interface Growth {
  months: MonthTotal[];
  thisMonth: MonthTotal;
  lastMonth: MonthTotal;
  /** Percent change in money booked, or null when last month was zero. */
  centsChange: number | null;
  countChange: number | null;
  win: { chosen: number; total: number; percent: number | null };
  /** False until there is something to compare: fewer than two months of history. */
  enoughHistory: boolean;
}

export const WIN_RATE_DAYS = 90;
export const CHART_MONTHS = 6;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthStart(date: Date, offset: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

function change(now: number, before: number): number | null {
  if (before === 0) return null;
  return Math.round(((now - before) / before) * 100);
}

export function summarizeGrowth(quotes: GrowthQuote[], now: Date): Growth {
  const accepted = quotes.filter((q) => q.status === "accepted" && q.responded_at);
  const months: MonthTotal[] = [];
  for (let back = CHART_MONTHS - 1; back >= 0; back -= 1) {
    const start = monthStart(now, -back);
    const end = monthStart(now, -back + 1);
    const inMonth = accepted.filter((q) => {
      const at = new Date(q.responded_at as string);
      return at >= start && at < end;
    });
    months.push({
      start,
      label: MONTH_NAMES[start.getMonth()],
      cents: inMonth.reduce((total, q) => total + q.amount_cents, 0),
      count: inMonth.length,
    });
  }
  const thisMonth = months[months.length - 1];
  const lastMonth = months[months.length - 2];

  const since = now.getTime() - WIN_RATE_DAYS * 86_400_000;
  const recent = quotes.filter(
    (q) => q.status !== "withdrawn" && new Date(q.created_at).getTime() >= since,
  );
  const chosen = recent.filter((q) => q.status === "accepted").length;

  // Growth can only be judged once a pro has a month behind the current one.
  const earliest = quotes.reduce<number | null>((min, q) => {
    const t = new Date(q.created_at).getTime();
    return min === null || t < min ? t : min;
  }, null);
  const enoughHistory = earliest !== null && earliest < thisMonth.start.getTime();

  return {
    months,
    thisMonth,
    lastMonth,
    centsChange: change(thisMonth.cents, lastMonth.cents),
    countChange: change(thisMonth.count, lastMonth.count),
    win: { chosen, total: recent.length, percent: recent.length === 0 ? null : Math.round((chosen / recent.length) * 100) },
    enoughHistory,
  };
}
