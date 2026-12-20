"use client";

// Maintenance that comes round again: furnace checks, gutters, pest visits.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Property, Unit } from "@/lib/manage-model";
import { plainDate } from "@/lib/repair-model";
import { listCategories } from "@/components/manage/repair-data";
import { addRepeat, listRepeats, removeRepeat, type NewRepeat } from "@/components/manage/planning-data";
import { Card, field, primaryButton, quietButton } from "@/components/manage/ui";

const EVERY: Record<number, string> = { 1: "Every month", 3: "Every 3 months", 6: "Every 6 months", 12: "Every year" };
const EMPTY: NewRepeat = { property_id: "", unit_id: null, category_slug: "", title: "", description: "", every_months: 6, next_due: "" };

export function Repeats({ organizationId, properties, units }: { organizationId: string; properties: Property[]; units: Unit[] }) {
  const queryClient = useQueryClient();
  const repeats = useQuery({ queryKey: ["manage", "repeats", organizationId], queryFn: () => listRepeats(organizationId) });
  const categories = useQuery({ queryKey: ["manage", "categories"], queryFn: listCategories, staleTime: 5 * 60_000 });
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  const [input, setInput] = useState<NewRepeat>(EMPTY);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["manage"] });
  const add = useMutation({
    mutationFn: () => addRepeat(organizationId, input),
    onSuccess: async () => {
      setInput(EMPTY);
      setOpen(false);
      await refresh();
    },
  });
  const remove = useMutation({ mutationFn: removeRepeat, onSettled: refresh });
  const set = (patch: Partial<NewRepeat>) => setInput((current) => ({ ...current, ...patch }));
  const active = properties.filter((property) => !property.archived_at);
  const name = (propertyId: string, unitId: string | null) => {
    const property = properties.find((p) => p.id === propertyId)?.name ?? "Property";
    const unit = units.find((u) => u.id === unitId)?.label;
    return unit ? `${property}, ${unit}` : property;
  };

  return (
    <Card title="Repeating maintenance">
      <p className="mb-2 text-[13px] text-[#475569]">
        The repair is added to your list two weeks before it is due. It is not sent to professionals until you choose to.
      </p>
      {repeats.error || remove.error ? <p role="alert" className="mb-2 text-[13.5px] text-[#B42318]">{((repeats.error ?? remove.error) as Error).message}</p> : null}
      <ul className="mb-3 divide-y divide-[#EDF1F7]">
        {(repeats.data ?? []).map((repeat) => (
          <li key={repeat.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
            <span>
              <strong className="block text-[14.5px]">{repeat.title}</strong>
              <span className="block text-[13px] text-[#475569]">
                {name(repeat.property_id, repeat.unit_id)} · {EVERY[repeat.every_months]} · next {plainDate(repeat.next_due)}
              </span>
            </span>
            {asking === repeat.id ? (
              <span className="flex flex-wrap items-center gap-2 text-[13px]">
                Stop repeating this?
                <button
                  type="button"
                  disabled={remove.isPending}
                  className={quietButton + " !border-[#B42318] !text-[#B42318]"}
                  onClick={() => {
                    remove.mutate(repeat.id);
                    setAsking(null);
                  }}
                >
                  Yes, stop it
                </button>
                <button type="button" className={quietButton} onClick={() => setAsking(null)}>Keep it</button>
              </span>
            ) : (
              <button type="button" disabled={remove.isPending} className={quietButton} onClick={() => setAsking(repeat.id)}>Stop</button>
            )}
          </li>
        ))}
      </ul>
      {!open ? (
        <button type="button" className={quietButton} disabled={active.length === 0} onClick={() => setOpen(true)}>Add repeating maintenance</button>
      ) : (
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            add.mutate();
          }}
        >
          <label className="block text-[13px] font-bold">
            Property
            <select required value={input.property_id} onChange={(e) => set({ property_id: e.target.value, unit_id: null })} className={field}>
              <option value="" disabled>Choose a property</option>
              {active.map((property) => <option key={property.id} value={property.id}>{property.name}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            Unit (optional)
            <select value={input.unit_id ?? ""} onChange={(e) => set({ unit_id: e.target.value || null })} className={field}>
              <option value="">Whole property</option>
              {units.filter((u) => u.property_id === input.property_id && !u.archived_at).map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            Type of work
            <select required value={input.category_slug} onChange={(e) => set({ category_slug: e.target.value })} className={field}>
              <option value="" disabled>Choose a service</option>
              {(categories.data ?? []).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            How often
            <select value={input.every_months} onChange={(e) => set({ every_months: Number(e.target.value) })} className={field}>
              {Object.entries(EVERY).map(([months, label]) => <option key={months} value={months}>{label}</option>)}
            </select>
          </label>
          <label className="block text-[13px] font-bold">
            Short title
            <input required minLength={3} maxLength={150} placeholder="For example: Furnace check" value={input.title} onChange={(e) => set({ title: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold">
            Next due date
            <input required type="date" value={input.next_due} onChange={(e) => set({ next_due: e.target.value })} className={field} />
          </label>
          <label className="block text-[13px] font-bold sm:col-span-2">
            What needs doing (professionals will read this)
            <textarea required minLength={5} maxLength={5000} rows={3} value={input.description} onChange={(e) => set({ description: e.target.value })} className={field + " h-auto py-2"} />
          </label>
          {add.isError ? <p role="alert" className="text-[13.5px] text-[#B42318] sm:col-span-2">{(add.error as Error).message}</p> : null}
          <div className="flex gap-2 sm:col-span-2">
            <button type="submit" disabled={add.isPending} className={primaryButton}>{add.isPending ? "Saving…" : "Save schedule"}</button>
            <button type="button" onClick={() => setOpen(false)} className={quietButton}>Cancel</button>
          </div>
        </form>
      )}
    </Card>
  );
}
