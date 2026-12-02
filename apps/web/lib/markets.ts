// Markets: which places FixIt serves, and in what state of readiness. A state
// and a city each have a status; a city is open to the public only when both
// are active. This file holds the rules the screens share.

import { stateName } from "./city-label.ts";

export type MarketStatus = "active" | "coming_soon" | "inactive";

export const MARKET_STATUSES: Array<{ value: MarketStatus; label: string; hint: string }> = [
  { value: "active", label: "Active", hint: "Open: customers can ask and pros are matched." },
  { value: "coming_soon", label: "Coming soon", hint: "Shown as on its way. People can join the waiting list." },
  { value: "inactive", label: "Inactive", hint: "Not offered. People can still join the waiting list." },
];

export function statusLabel(status: string): string {
  return MARKET_STATUSES.find((item) => item.value === status)?.label ?? "Inactive";
}

export function isMarketStatus(value: unknown): value is MarketStatus {
  return value === "active" || value === "coming_soon" || value === "inactive";
}

export interface MarketState {
  code: string;
  name: string;
  status: MarketStatus;
}

export interface MarketCity {
  label: string;
  state: string;
  status: MarketStatus;
}

/**
 * What a visitor sees for a city: its own status, held back by its state. A
 * city in an inactive state is inactive; in a coming-soon state it can be at
 * most coming soon.
 */
export function effectiveStatus(city: MarketCity, states: MarketState[]): MarketStatus {
  const state = states.find((item) => item.code === city.state.toUpperCase());
  if (!state || state.status === "inactive" || city.status === "inactive") return "inactive";
  if (state.status === "coming_soon") return "coming_soon";
  return city.status;
}

/** Cities a pro may add to their service area: open now, or on their way inside an active state. */
export function citiesProCanPick(cities: MarketCity[], states: MarketState[]): MarketCity[] {
  return cities.filter((city) => {
    const state = states.find((item) => item.code === city.state.toUpperCase());
    return state?.status === "active" && (city.status === "active" || city.status === "coming_soon");
  });
}

/** The two-letter state at the end of a label such as "Akron, OH". */
export function stateOfLabel(label: string): string | null {
  const match = /,\s*([A-Za-z]{2})\s*$/u.exec(label);
  return match ? match[1].toUpperCase() : null;
}

/** A five-digit ZIP code, or null when the text is not one. */
export function cleanZip(text: string): string | null {
  const match = /^\s*(\d{5})(?:-\d{4})?\s*$/u.exec(text);
  return match ? match[1] : null;
}

/** A list of ZIP codes typed with commas, spaces or new lines. Bad ones are reported, not dropped silently. */
export function parseZips(text: string): { zips: string[]; bad: string[] } {
  const zips: string[] = [];
  const bad: string[] = [];
  for (const piece of text.split(/[\s,;]+/u).filter(Boolean)) {
    const zip = cleanZip(piece);
    if (!zip) bad.push(piece);
    else if (!zips.includes(zip)) zips.push(zip);
  }
  return { zips, bad };
}

export const TRAVEL_RADII = [5, 10, 15, 25, 50, 100];

/** "Akron, OH" becomes "Akron, Ohio". With no city it says "your area", so no page names a place it does not know. */
export function placeName(label: string | null | undefined): string {
  if (!label) return "your area";
  const code = stateOfLabel(label);
  const state = code ? stateName(code) : null;
  return state ? `${label.split(",")[0].trim()}, ${state}` : label.trim();
}

/**
 * The places a page says it serves, for search results: "Akron and Cuyahoga Falls, Ohio".
 * Takes the open cities in the chosen city's state, in the owner's order, and names the first two.
 */
export function placesPhrase(chosen: string | null | undefined, open: string[]): string {
  if (!chosen) return "your area";
  const code = stateOfLabel(chosen);
  const sameState = open.filter((label) => stateOfLabel(label) === code);
  const names = [chosen, ...sameState.filter((label) => label !== chosen)].slice(0, 2).map((label) => label.split(",")[0].trim());
  const state = code ? stateName(code) : null;
  const joined = names.join(" and ");
  return state ? `${joined}, ${state}` : joined;
}
