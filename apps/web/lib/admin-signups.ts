// The plain rules behind the Sign-ups list: who counts as new, how the list is
// ordered and how the filter buttons group people. No screen code lives here.

export type SignupKind = "customer" | "pro" | "landlord" | "company";

export interface Signup {
  key: string;
  kind: SignupKind;
  name: string;
  contact: string | null;
  phone: string | null;
  email: string | null;
  status: string | null;
  joined: string;
}

export type Filter = "all" | "customer" | "pro" | "property";

const DAY = 24 * 60 * 60 * 1000;

function time(value: string): number {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/** Newest first; a row with an unreadable date sinks to the bottom. */
export function newestFirst(rows: Signup[]): Signup[] {
  return [...rows].sort((a, b) => time(b.joined) - time(a.joined));
}

export function matchesFilter(row: Signup, filter: Filter): boolean {
  if (filter === "all") return true;
  if (filter === "property") return row.kind === "landlord" || row.kind === "company";
  return row.kind === filter;
}

/** Joined in the last 24 hours. */
export function isNew(row: Signup, now = Date.now()): boolean {
  const joined = time(row.joined);
  return joined > 0 && now - joined < DAY;
}

/** A phone number for a tap-to-call link: digits and a leading plus only. */
export function dialable(phone: string): string {
  return phone.replace(/[^\d+]/g, "");
}
