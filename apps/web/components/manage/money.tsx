"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Paperclip, Plus, Printer } from "lucide-react";
import type { Organization, Property, Unit } from "@/lib/manage-model";
import { filterRecords, toCsv, totals, totalsBy, type MoneyFilter, type MoneyRecord } from "@/lib/money-model";
import { dollarsToCents, money, plainDate, type Repair } from "@/lib/repair-model";
import { listProperties, listUnits } from "@/components/manage/data";
import { listRepairs } from "@/components/manage/repair-data";
import { addRecord, fileLink, listRecords, removeRecord, setPaid, type NewRecord } from "@/components/manage/money-data";
import { useAccess } from "@/components/manage/access";
import { Card, ErrorState, field, Loading, primaryButton, quietButton, fileInput, PageHeader } from "@/components/manage/ui";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const select = field.replace("mt-1 ", "").replace("w-full", "w-auto");

const today = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export function Money({ organization }: { organization: Organization }) {
  const access = useAccess();
  const queryClient = useQueryClient();
  const base = useQuery({
    queryKey: ["manage", "money", organization.id],
    queryFn: async () => {
      const [properties, units, repairs, records] = await Promise.all([
        listProperties(organization.id),
        listUnits(organization.id),
        listRepairs(organization.id),
        listRecords(organization.id),
      ]);
      return { properties, units, repairs, records };
    },
  });
  const [filter, setFilter] = useState<MoneyFilter>({ propertyId: "all", year: String(new Date().getFullYear()), month: "all", paid: "all" });
  const [form, setForm] = useState<{ repair: Repair | null } | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["manage", "money"] });
  const paid = useMutation({ mutationFn: (input: { id: string; paid: boolean }) => setPaid(input.id, input.paid), onSettled: refresh });
  const remove = useMutation({ mutationFn: removeRecord, onSettled: refresh });
  const open = useMutation({
    mutationFn: fileLink,
    onSuccess: (url) => window.open(url, "_blank", "noopener"),
  });

  if (base.isPending) return <Loading label="Loading your records…" />;
  if (base.isError) return <ErrorState message={(base.error as Error).message} onRetry={() => base.refetch()} />;

  const { properties, units, repairs, records } = base.data;
  const shown = filterRecords(records, filter);
  const sum = totals(shown);
  const years = [...new Set([String(new Date().getFullYear()), ...records.map((r) => r.spent_on.slice(0, 4))])].sort().reverse();
  const where = (record: { property_id: string; unit_id: string | null }) => ({
    property: properties.find((p) => p.id === record.property_id)?.name ?? "Property",
    unit: units.find((u) => u.id === record.unit_id)?.label ?? "",
  });
  const place = (record: { property_id: string; unit_id: string | null }) => {
    const { property, unit } = where(record);
    return unit ? `${property}, ${unit}` : property;
  };
  // One year shows its months; all years shows a line for each year.
  const periods = totalsBy(shown, (r) => (filter.year === "all" ? r.spent_on.slice(0, 4) : r.spent_on.slice(5, 7)));
  const byProperty = totalsBy(shown, (r) => where(r).property);
  const largest = Math.max(1, ...periods.map((p) => p.cents));
  const recorded = new Set(records.map((r) => r.maintenance_request_id).filter(Boolean));
  const unrecorded = repairs.filter((r) => r.status === "completed" && !recorded.has(r.id) && (r.final_cost_cents ?? r.estimated_cost_cents ?? 0) > 0);

  const download = () => {
    // The mark at the start tells spreadsheet programs the text is UTF-8.
    const blob = new Blob(["﻿", toCsv(shown, where)], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `fixit-costs-${filter.year}${filter.month === "all" ? "" : "-" + filter.month}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <>
      <PageHeader title="Money" subtitle="What you spent on repairs, what is paid and what is still owed.">
          <button type="button" className={quietButton} disabled={shown.length === 0} onClick={download}>
            <Download className="h-4 w-4" aria-hidden="true" /> Spreadsheet
          </button>
          <button type="button" className={quietButton} onClick={() => window.print()}>
            <Printer className="h-4 w-4" aria-hidden="true" /> Print or save PDF
          </button>
          <button type="button" className={access.changeMoney ? primaryButton : "hidden"} disabled={properties.length === 0} onClick={() => setForm({ repair: null })}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add a cost
          </button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap gap-2 print:hidden">
        <select aria-label="Property" value={filter.propertyId} onChange={(e) => setFilter({ ...filter, propertyId: e.target.value })} className={select}>
          <option value="all">All properties</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <select aria-label="Year" value={filter.year} onChange={(e) => setFilter({ ...filter, year: e.target.value })} className={select}>
          <option value="all">All years</option>
          {years.map((year) => <option key={year} value={year}>{year}</option>)}
        </select>
        <select aria-label="Month" value={filter.month} onChange={(e) => setFilter({ ...filter, month: e.target.value })} className={select}>
          <option value="all">All months</option>
          {MONTHS.map((name, index) => <option key={name} value={String(index + 1).padStart(2, "0")}>{name}</option>)}
        </select>
        <select aria-label="Paid or unpaid" value={filter.paid} onChange={(e) => setFilter({ ...filter, paid: e.target.value as MoneyFilter["paid"] })} className={select}>
          <option value="all">Paid and unpaid</option>
          <option value="paid">Paid only</option>
          <option value="unpaid">Unpaid only</option>
        </select>
      </div>

      {form ? (
        <RecordForm
          key={form.repair?.id ?? "new"}
          organizationId={organization.id}
          properties={properties}
          units={units}
          repair={form.repair}
          onDone={async () => {
            setForm(null);
            await refresh();
          }}
          onCancel={() => setForm(null)}
        />
      ) : null}

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Total", value: sum.total },
          { label: "Paid", value: sum.paid },
          { label: "Still to pay", value: sum.unpaid },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-[#E4E9F1] bg-white p-4 shadow-sm">
            <span className="block text-[12.5px] text-[#5B6880]">{item.label}</span>
            <strong className="font-display text-[26px]">{money(item.value)}</strong>
          </div>
        ))}
      </div>

      {access.changeMoney && unrecorded.length > 0 ? (
        <div className="print:hidden">
          <Card title="Finished repairs not recorded yet">
            <ul className="divide-y divide-[#EDF1F7]">
              {unrecorded.map((repair) => (
                <li key={repair.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
                  <span className="text-[13.5px]">
                    <strong>{repair.title}</strong> · {place(repair)} · {money(repair.final_cost_cents ?? repair.estimated_cost_cents)}
                  </span>
                  <button type="button" className={quietButton} onClick={() => setForm({ repair })}>Record it</button>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      {shown.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title={filter.year === "all" ? "By year" : `By month, ${filter.year}`}>
            <ul className="space-y-1.5 text-[13.5px]">
              {periods.map((period) => (
                <li key={period.key} className="grid grid-cols-[86px_1fr_90px] items-center gap-2">
                  <span>{filter.year === "all" ? period.key : MONTHS[Number(period.key) - 1]}</span>
                  <span className="h-2.5 rounded-r bg-[#D9560B] print:hidden" style={{ width: `${Math.max(2, (period.cents / largest) * 100)}%` }} aria-hidden="true" />
                  <strong className="col-start-3 text-right">{money(period.cents)}</strong>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="By property">
            <ul className="space-y-1.5 text-[13.5px]">
              {byProperty.map((row) => (
                <li key={row.key} className="flex justify-between gap-3"><span>{row.key}</span><strong>{money(row.cents)}</strong></li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}

      <Card title="Records">
        {paid.error || remove.error || open.error ? (
          <p role="alert" className="mb-2 text-[13.5px] text-[#B42318]">{((paid.error ?? remove.error ?? open.error) as Error).message}</p>
        ) : null}
        {shown.length === 0 ? <p className="text-[13.5px] text-[#475569]">Nothing recorded for this choice.</p> : null}
        <ul className="divide-y divide-[#EDF1F7]">
          {shown.map((record) => (
            <li key={record.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="min-w-0">
                <strong className="block text-[14px]">{money(record.amount_cents)} · {record.vendor}</strong>
                <span className="block text-[13px] text-[#475569]">
                  {plainDate(record.spent_on)} · {place(record)} · {record.description}
                  {record.invoice_number ? ` · invoice ${record.invoice_number}` : ""}
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2.5 py-1 text-[11.5px] font-bold ${record.paid ? "bg-[#DCF3E2] text-[#136C34]" : "bg-[#FFF4D6] text-[#7A5200]"}`}>
                  {record.paid ? "Paid" : "Unpaid"}
                </span>
                <span className="flex gap-2 print:hidden">
                  {record.file_path ? (
                    <button type="button" className={quietButton} onClick={() => open.mutate(record.file_path!)}>
                      <Paperclip className="h-3.5 w-3.5" aria-hidden="true" /> File
                    </button>
                  ) : null}
                  <button type="button" className={access.changeMoney ? quietButton : "hidden"} disabled={paid.isPending} onClick={() => paid.mutate({ id: record.id, paid: !record.paid })}>
                    {record.paid ? "Mark unpaid" : "Mark paid"}
                  </button>
                  <button
                    type="button"
                    className={access.changeMoney ? quietButton : "hidden"}
                    disabled={remove.isPending}
                    onClick={() => {
                      if (window.confirm(`Delete the ${money(record.amount_cents)} record from ${record.vendor}? This cannot be undone.`)) remove.mutate(record);
                    }}
                  >
                    Delete
                  </button>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <p className="text-[12.5px] text-[#475569]">These are your own records. FixIt does not take or send payments for the work.</p>
    </>
  );
}

function RecordForm({
  organizationId,
  properties,
  units,
  repair,
  onDone,
  onCancel,
}: {
  organizationId: string;
  properties: Property[];
  units: Unit[];
  repair: Repair | null;
  onDone: () => void;
  onCancel: () => void;
}) {
  const cost = repair ? repair.final_cost_cents ?? repair.estimated_cost_cents : null;
  const [input, setInput] = useState({
    property_id: repair?.property_id ?? "",
    unit_id: repair?.unit_id ?? "",
    kind: "invoice" as MoneyRecord["kind"],
    vendor: "",
    description: repair?.title ?? "",
    invoice_number: "",
    amount: cost ? (cost / 100).toFixed(2) : "",
    spent_on: today(),
    paid: false,
  });
  const [file, setFile] = useState<File | null>(null);
  const cents = dollarsToCents(input.amount);
  const save = useMutation({
    mutationFn: () => {
      const record: NewRecord = {
        property_id: input.property_id,
        unit_id: input.unit_id || null,
        maintenance_request_id: repair?.id ?? null,
        kind: input.kind,
        vendor: input.vendor.trim(),
        description: input.description.trim(),
        invoice_number: input.invoice_number.trim() || null,
        amount_cents: cents!,
        spent_on: input.spent_on,
        paid: input.paid,
      };
      return addRecord(organizationId, record, file);
    },
    onSuccess: onDone,
  });
  const set = (patch: Partial<typeof input>) => setInput((current) => ({ ...current, ...patch }));
  const amountBad = input.amount !== "" && (cents === null || Number.isNaN(cents) || cents <= 0);

  return (
    <div className="print:hidden">
      <Card title={repair ? `Record: ${repair.title}` : "Add a cost"}>
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (cents && cents > 0) save.mutate();
          }}
        >
          <label className="block text-[13px] font-bold">
            Property
            <select required disabled={Boolean(repair)} value={input.property_id} onChange={(e) => set({ property_id: e.target.value, unit_id: "" })} className={field}>
              <option value="" disabled>Choose a property</option>
              {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            Unit (optional)
            <select disabled={Boolean(repair)} value={input.unit_id} onChange={(e) => set({ unit_id: e.target.value })} className={field}>
              <option value="">Whole property</option>
              {units.filter((u) => u.property_id === input.property_id).map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            Type
            <select value={input.kind} onChange={(e) => set({ kind: e.target.value as MoneyRecord["kind"] })} className={field}>
              <option value="invoice">Invoice</option>
              <option value="expense">Other expense</option>
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            Paid to
            <input required minLength={2} maxLength={150} value={input.vendor} onChange={(e) => set({ vendor: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            What for
            <input required minLength={2} maxLength={500} value={input.description} onChange={(e) => set({ description: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            Amount in dollars
            <input required inputMode="decimal" placeholder="250.00" value={input.amount} onChange={(e) => set({ amount: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            Date
            <input required type="date" value={input.spent_on} onChange={(e) => set({ spent_on: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            Invoice number (optional)
            <input maxLength={60} value={input.invoice_number} onChange={(e) => set({ invoice_number: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            Photo or PDF of the bill (optional)
            <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className={fileInput} />
          </label>
          <label className="flex items-center gap-2 self-end text-[13.5px]">
            <input type="checkbox" checked={input.paid} onChange={(e) => set({ paid: e.target.checked })} /> Already paid
          </label>
          {amountBad ? <p role="alert" className="text-[13px] text-[#B42318] sm:col-span-2">Type an amount such as 250 or 250.50.</p> : null}
          {save.isError ? <p role="alert" className="text-[13.5px] text-[#B42318] sm:col-span-2">{(save.error as Error).message}</p> : null}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={save.isPending || !cents || cents <= 0} className={primaryButton}>{save.isPending ? "Saving…" : "Save"}</button>
            <button type="button" onClick={onCancel} className={quietButton}>Cancel</button>
          </div>
        </form>
      </Card>
    </div>
  );
}
