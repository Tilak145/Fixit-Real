// Totals and the spreadsheet download for a landlord's records. No database
// here, so Node can test it.

export interface MoneyRecord {
  id: string;
  property_id: string;
  unit_id: string | null;
  maintenance_request_id: string | null;
  kind: "invoice" | "expense";
  vendor: string;
  description: string;
  invoice_number: string | null;
  amount_cents: number;
  spent_on: string;
  paid: boolean;
  paid_on: string | null;
  file_path: string | null;
}

export interface MoneyFilter {
  propertyId: string | "all";
  /** "2026", or "all". */
  year: string | "all";
  /** "01" to "12", or "all". */
  month: string | "all";
  paid: "all" | "paid" | "unpaid";
}

export function filterRecords(records: MoneyRecord[], filter: MoneyFilter): MoneyRecord[] {
  return records
    .filter((r) => filter.propertyId === "all" || r.property_id === filter.propertyId)
    .filter((r) => filter.year === "all" || r.spent_on.slice(0, 4) === filter.year)
    .filter((r) => filter.month === "all" || r.spent_on.slice(5, 7) === filter.month)
    .filter((r) => filter.paid === "all" || r.paid === (filter.paid === "paid"))
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on));
}

export function totals(records: MoneyRecord[]): { total: number; paid: number; unpaid: number } {
  const sum = (list: MoneyRecord[]) => list.reduce((all, r) => all + r.amount_cents, 0);
  const paid = sum(records.filter((r) => r.paid));
  const total = sum(records);
  return { total, paid, unpaid: total - paid };
}

/** Totals under one key (a month, a year or a property), in key order. */
export function totalsBy(records: MoneyRecord[], key: (record: MoneyRecord) => string): Array<{ key: string; cents: number }> {
  const sums = new Map<string, number>();
  for (const record of records) sums.set(key(record), (sums.get(key(record)) ?? 0) + record.amount_cents);
  return [...sums].map(([name, cents]) => ({ key: name, cents })).sort((a, b) => a.key.localeCompare(b.key));
}

/** One spreadsheet cell. A value that a spreadsheet would run as a formula is made plain text. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/u.test(value) ? `'${value}` : value;
  return /[",\n\r]/u.test(safe) ? `"${safe.replace(/"/gu, '""')}"` : safe;
}

export function toCsv(records: MoneyRecord[], where: (record: MoneyRecord) => { property: string; unit: string }): string {
  const rows = [["Date", "Property", "Unit", "Type", "Paid to", "Description", "Invoice number", "Amount (USD)", "Paid", "Paid on"]];
  for (const r of records) {
    const place = where(r);
    rows.push([
      r.spent_on,
      place.property,
      place.unit,
      r.kind === "invoice" ? "Invoice" : "Expense",
      r.vendor,
      r.description,
      r.invoice_number ?? "",
      (r.amount_cents / 100).toFixed(2),
      r.paid ? "Yes" : "No",
      r.paid_on ?? "",
    ]);
  }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}
