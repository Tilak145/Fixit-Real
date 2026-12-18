/**
 * Pros inviting pros: what the database reports and how the screen words it.
 * The rules themselves (an invite counts after the invited pro finishes a job,
 * 5 invites make a free month, 3 months at most) live in the database.
 * Free of imports so the wording can be tested directly.
 */

export interface InviteSummary {
  code: string;
  /** Invited pros who have finished a job: these are the ones that count. */
  counted: number;
  /** Invited pros who have joined, counted or not. */
  joined: number;
  per_month: number;
  months_earned: number;
  months_applied: number;
  months_cap: number;
}

export interface InviteProgress {
  /** Invites toward the next free month, e.g. 3 of 5. */
  toward: number;
  of: number;
  percent: number;
  atCap: boolean;
  headline: string;
  waiting: number;
}

export function inviteProgress(summary: InviteSummary): InviteProgress {
  const atCap = summary.months_earned >= summary.months_cap;
  const toward = atCap ? summary.per_month : summary.counted % summary.per_month;
  const waiting = Math.max(0, summary.joined - summary.counted);
  const headline = atCap
    ? `You have earned the most free months invites give (${summary.months_cap}).`
    : `${toward} of ${summary.per_month} invited pros have finished a job. Every ${summary.per_month} earns you 1 free month.`;
  return {
    toward,
    of: summary.per_month,
    percent: Math.round((toward / summary.per_month) * 100),
    atCap,
    headline,
    waiting,
  };
}

/** What to say about free months already earned. */
export function monthsLine(summary: InviteSummary): string | null {
  if (summary.months_earned === 0) return null;
  const plural = (n: number) => `${n} free ${n === 1 ? "month" : "months"}`;
  const pending = summary.months_earned - summary.months_applied;
  if (pending > 0) {
    return `You earned ${plural(summary.months_earned)}. ${plural(summary.months_applied)} already added; FixIt will credit the other ${pending} to your plan.`;
  }
  return `You earned ${plural(summary.months_earned)}, added to your free period.`;
}

/** A message a pro can send as it is. */
export function inviteMessage(code: string, siteUrl: string): string {
  return `I use FixIt to get local home-repair jobs. Join with my invite code ${code} when you sign up: ${siteUrl}/for-businesses?invite=${encodeURIComponent(code)}`;
}

/** A code typed by hand: trimmed and upper-cased, as the database reads it. */
export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/gu, "-");
}
