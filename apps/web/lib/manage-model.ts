// The rules of the property dashboard that need no database, so Node can test them.

export type OrganizationKind = "landlord" | "company";

export interface Organization {
  id: string;
  kind: OrganizationKind;
  name: string;
  phone: string | null;
  status: "pending" | "approved" | "rejected";
}

export type PropertyKind = "residential" | "apartment" | "commercial" | "vacation";

export const PROPERTY_KINDS: Array<{ value: PropertyKind; label: string }> = [
  { value: "residential", label: "Residential home" },
  { value: "apartment", label: "Apartment building" },
  { value: "commercial", label: "Commercial" },
  { value: "vacation", label: "Vacation rental" },
];

export function propertyKindLabel(value: string): string {
  return PROPERTY_KINDS.find((kind) => kind.value === value)?.label ?? value;
}

export interface Property {
  id: string;
  name: string;
  kind: PropertyKind;
  address: string;
  city: string;
  description: string | null;
  photo_path: string | null;
  archived_at: string | null;
}

export interface Unit {
  id: string;
  property_id: string;
  label: string;
  notes: string | null;
  archived_at: string | null;
}

/** A database refusal in words a person can act on. Signed-out requests are refused by design. */
export function readableError(message: string): string {
  return /permission denied for|jwt expired/iu.test(message) ? "You are signed out. Please log in again." : message;
}

export const BULK_UNIT_LIMIT = 500;

export interface UnitRange {
  /** Building letters, for example "A" to "F". Leave both empty for plain numbers. */
  fromBuilding: string;
  toBuilding: string;
  /** Unit numbers inside each building. */
  first: string;
  last: string;
}

export interface UnitPlan {
  /** Names to add: "A-1", or "1" when there are no buildings. */
  labels: string[];
  /** How many in the range the property already has. */
  skipped: number;
  /** Why nothing can be added yet, or null. */
  problem: string | null;
}

/** The units a "many at once" range stands for, leaving out ones already there. */
export function planUnits(range: UnitRange, existing: string[]): UnitPlan {
  const none = (problem: string): UnitPlan => ({ labels: [], skipped: 0, problem });
  const from = range.fromBuilding.trim().toUpperCase();
  const to = range.toBuilding.trim().toUpperCase() || from;
  if (!from && to) return none("Choose the first building letter.");
  if (from && (!/^[A-Z]$/u.test(from) || !/^[A-Z]$/u.test(to))) return none("A building is one letter, A to Z.");
  if (from > to) return none("The last building must come after the first.");
  if (!/^\d{1,4}$/u.test(range.first.trim()) || !/^\d{1,4}$/u.test(range.last.trim())) return none("Enter the first and last unit number.");
  const first = Number(range.first);
  const last = Number(range.last);
  if (first > last) return none("The last number must not be smaller than the first.");

  const buildings: string[] = [];
  if (from) {
    for (let code = from.charCodeAt(0); code <= to.charCodeAt(0); code += 1) buildings.push(`${String.fromCharCode(code)}-`);
  } else {
    buildings.push("");
  }
  const total = buildings.length * (last - first + 1);
  if (total > BULK_UNIT_LIMIT) return none(`That is ${total} units. Add ${BULK_UNIT_LIMIT} or fewer at a time.`);

  const taken = new Set(existing.map((label) => label.trim().toUpperCase()));
  const labels: string[] = [];
  for (const building of buildings) {
    for (let number = first; number <= last; number += 1) {
      const label = `${building}${number}`;
      if (!taken.has(label)) labels.push(label);
    }
  }
  return { labels, skipped: total - labels.length, problem: null };
}

export interface PropertyFilter {
  search: string;
  kind: PropertyKind | "all";
  archived: boolean;
}

/** The properties a search and filter leave, in name order. */
export function filterProperties(properties: Property[], filter: PropertyFilter): Property[] {
  const words = filter.search.trim().toLowerCase();
  return properties
    .filter((property) => Boolean(property.archived_at) === filter.archived)
    .filter((property) => filter.kind === "all" || property.kind === filter.kind)
    .filter((property) => !words || `${property.name} ${property.address} ${property.city}`.toLowerCase().includes(words))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** A storage path for a property photo; the first part is what the access rule checks. */
export function propertyPhotoPath(organizationId: string, propertyId: string, fileName: string, now: number = Date.now()): string {
  const ending = /\.([a-z0-9]{2,5})$/iu.exec(fileName)?.[1]?.toLowerCase() ?? "jpg";
  return `${organizationId}/properties/${propertyId}-${now}.${ending}`;
}

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const PHOTO_MAX_BYTES = 8 * 1024 * 1024;

/** Why a photo cannot be used, or null when it can. */
export function photoProblem(file: { type: string; size: number }): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Choose a JPG, PNG or WebP picture.";
  if (file.size > PHOTO_MAX_BYTES) return "That picture is larger than 8 MB. Choose a smaller one.";
  return null;
}
