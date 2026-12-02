import assert from "node:assert/strict";
import { test } from "node:test";
import { filterRecords, toCsv, totals, totalsBy, type MoneyRecord } from "./money-model.ts";

const record = (id: string, over: Partial<MoneyRecord> = {}): MoneyRecord => ({
  id, property_id: "p1", unit_id: null, maintenance_request_id: null, kind: "invoice", vendor: "Vendor", description: "Work",
  invoice_number: null, amount_cents: 10000, spent_on: "2026-03-10", paid: false, paid_on: null, file_path: null, ...over,
});

const list = [
  record("a", { paid: true }),
  record("b", { property_id: "p2", spent_on: "2026-04-01", amount_cents: 2500 }),
  record("c", { spent_on: "2025-12-31", amount_cents: 500 }),
];

test("records are filtered by property, year, month and paid, newest first", () => {
  const all = { propertyId: "all", year: "all", month: "all", paid: "all" } as const;
  assert.deepEqual(filterRecords(list, all).map((r) => r.id), ["b", "a", "c"]);
  assert.deepEqual(filterRecords(list, { ...all, year: "2026", propertyId: "p1" }).map((r) => r.id), ["a"]);
  assert.deepEqual(filterRecords(list, { ...all, month: "12" }).map((r) => r.id), ["c"]);
  assert.deepEqual(filterRecords(list, { ...all, paid: "unpaid" }).map((r) => r.id), ["b", "c"]);
});

test("totals split paid from unpaid and group by any key", () => {
  assert.deepEqual(totals(list), { total: 13000, paid: 10000, unpaid: 3000 });
  assert.deepEqual(totalsBy(list, (r) => r.spent_on.slice(0, 4)), [{ key: "2025", cents: 500 }, { key: "2026", cents: 12500 }]);
});

test("the download quotes commas and never lets a cell run as a formula", () => {
  const csv = toCsv([record("x", { vendor: "=HYPERLINK(\"bad\")", description: "Pipes, valves", amount_cents: 12345 })], () => ({ property: "Oak", unit: "A-1" }));
  const line = csv.split("\r\n")[1];
  assert.ok(line.includes(`"'=HYPERLINK(""bad"")"`));
  assert.ok(line.includes('"Pipes, valves"'));
  assert.ok(line.includes("123.45"));
});
