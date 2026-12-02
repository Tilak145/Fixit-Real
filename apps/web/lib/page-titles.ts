// What search engines show for each page: the words people type, and the place.
// The place follows the city the visitor is shopping in, so a page never names a
// city the site does not serve. No promise that a pro is available, because a page
// may have none yet.

import { SERVICE_CONTENT } from "./service-content.ts";

const TRADE_WORDS: Record<string, string> = {
  plumbing: "Plumbers",
  electrical: "Electricians",
  hvac: "Heating & Air Conditioning (HVAC)",
  "garage-doors": "Garage Door Repair",
  roofing: "Roofers",
  "appliance-repair": "Appliance Repair",
  handyman: "Handyman Services",
  cleaning: "House Cleaning",
  "pest-control": "Pest Control",
  landscaping: "Landscapers",
  "snow-removal": "Snow Removal",
};

const fill = (text: string, place: string, places: string) => text.replaceAll("{place}", place).replaceAll("{places}", places);

/** place is "Akron, Ohio"; places is "Akron and Cuyahoga Falls, Ohio" (see lib/markets.ts). */
export function serviceTitle(slug: string, name: string, place = "your area"): string {
  const own = SERVICE_CONTENT[slug]?.title;
  return own ? fill(own, place, place) : `${TRADE_WORDS[slug] ?? name} in ${place} — FixIt`;
}

export function serviceDescription(slug: string, name: string, places = "your area"): string {
  const own = SERVICE_CONTENT[slug]?.description;
  if (own) return fill(own, places, places);
  const trade = TRADE_WORDS[slug] ?? name;
  return `${trade} in ${places}. Describe your job once and compare prices from local professionals. Free to request.`;
}

export function homeTitle(place: string): string {
  return `FixIt — Home Repair Pros in ${place}`;
}

export function homeDescription(places: string): string {
  return `Compare prices from local plumbers, electricians, HVAC, roofers, cleaners and more in ${places}. Free to request.`;
}

export function requestTitle(place: string): string {
  return `Free Home Repair Quotes in ${place} — FixIt`;
}

export function proJoinTitle(place: string): string {
  return `Get Home Repair Jobs in ${place} — Join FixIt as a Pro`;
}