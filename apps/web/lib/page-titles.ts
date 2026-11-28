// What search engines show for each service page: the words people type, and the
// place. No promise that a pro is available, because a page may have none yet.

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

export function serviceTitle(slug: string, name: string): string {
  return `${TRADE_WORDS[slug] ?? name} in Akron, Ohio — FixIt`;
}

export function serviceDescription(slug: string, name: string): string {
  const trade = TRADE_WORDS[slug] ?? name;
  return `${trade} in Akron and Cuyahoga Falls, Ohio. Describe your job once and compare prices from local professionals. Free to request.`;
}
