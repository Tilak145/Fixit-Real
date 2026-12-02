// What a pro must show in a place, and where we check it. The rules live in the
// database, set by the owner. This turns the rows into what the sign-up and the
// review screens show, and keeps Ohio's old behaviour if the rules cannot load.

export type VerificationKind = "license" | "registration" | "insurance" | "background" | "other";

export interface VerificationLink {
  id: string;
  state: string;
  city: string | null;
  kind: VerificationKind;
  label: string;
  url: string;
  active: boolean;
  sort_order: number;
}

export interface VerificationRule {
  id: string;
  state: string;
  city: string | null;
  category_slug: string | null;
  kind: VerificationKind;
  title: string;
  description: string | null;
  required: boolean;
  number_pattern: string | null;
  number_example: string | null;
  link_id: string | null;
  active: boolean;
  sort_order: number;
}

export const KIND_LABELS: Record<VerificationKind, string> = {
  license: "Licence",
  registration: "Business registration",
  insurance: "Insurance",
  background: "Background check",
  other: "Other",
};

/**
 * The rules that apply to a pro: their state's, plus those of any city they serve
 * that has its own, and only for the trades they offer. Ordered as the owner set.
 */
export function rulesFor(
  rules: VerificationRule[],
  where: { state: string; cities: string[]; trades: string[] },
): VerificationRule[] {
  const state = where.state.trim().toUpperCase();
  const cities = new Set(where.cities.map((city) => city.toLowerCase()));
  return rules
    .filter((rule) => rule.active && rule.state === state)
    .filter((rule) => rule.city === null || cities.has(rule.city.toLowerCase()) || cities.has(`${rule.city}, ${state}`.toLowerCase()))
    .filter((rule) => rule.category_slug === null || where.trades.includes(rule.category_slug))
    .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title));
}

/** Whether a number fits the rule's pattern; with no pattern, any 4 to 24 letters, digits or dashes. */
export function numberFits(rule: Pick<VerificationRule, "number_pattern">, value: string): boolean {
  const text = value.trim();
  if (!rule.number_pattern) return /^[A-Za-z0-9-]{4,24}$/u.test(text);
  try {
    return new RegExp(rule.number_pattern, "u").test(text);
  } catch {
    // A pattern that cannot run must never lock a pro out.
    return /^[A-Za-z0-9-]{4,24}$/u.test(text);
  }
}

/** Whether a pattern typed by the owner can be used at all. */
export function patternWorks(pattern: string): boolean {
  try {
    new RegExp(pattern, "u");
    return true;
  } catch {
    return false;
  }
}

export function linkOf(rule: Pick<VerificationRule, "link_id">, links: VerificationLink[]): VerificationLink | null {
  return links.find((link) => link.id === rule.link_id && link.active) ?? null;
}

/** An https address only, so a link can never run script. */
export function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}