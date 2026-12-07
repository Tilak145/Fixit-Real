"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Organization } from "@/lib/manage-model";
import { addDays, addMonths, calendarEvents, dayKey, fromDayKey, monthGrid, overdue, weekOf, type CalendarEvent } from "@/lib/calendar-model";
import { listProperties, listUnits } from "@/components/manage/data";
import { getJobActivity } from "@/components/manage/overview-data";
import { Repeats } from "@/components/manage/repeats";
import { useAccess } from "@/components/manage/access";
import { listRepairs } from "@/components/manage/repair-data";
import { Card, ErrorState, Loading, quietButton, PageHeader } from "@/components/manage/ui";

type View = "month" | "week" | "day";

const label = (key: string, options: Intl.DateTimeFormatOptions) => fromDayKey(key).toLocaleDateString("en-US", options);
const href = (event: CalendarEvent) => `/manage?view=repairs&repair=${event.repairId}`;
const tone = (event: CalendarEvent, today: string) =>
  event.done
    ? "bg-[#DCF3E2] text-[#136C34]"
    : event.day < today
      ? "bg-[#FDE7E7] text-[#B42318]"
      : event.kind === "visit"
        ? "bg-[#E0F4F4] text-[#0B6366]"
        : "bg-[#FFF4D6] text-[#7A5200]";

export function Calendar({ organization }: { organization: Organization }) {
  const access = useAccess();
  const records = useQuery({
    queryKey: ["manage", "calendar", organization.id],
    refetchInterval: 20_000,
    queryFn: async () => {
      const [properties, units, repairs] = await Promise.all([
        listProperties(organization.id),
        listUnits(organization.id),
        listRepairs(organization.id),
      ]);
      const jobs = repairs.map((repair) => repair.quote_request_id).filter((id): id is string => Boolean(id));
      const { visits } = await getJobActivity(jobs);
      return { properties, units, repairs, visits };
    },
  });
  const today = dayKey(new Date());
  const [view, setView] = useState<View>("month");
  const [selected, setSelected] = useState(today);

  if (records.isPending) return <Loading label="Loading your calendar…" />;
  if (records.isError) return <ErrorState message={(records.error as Error).message} onRetry={() => records.refetch()} />;

  const { properties, units, repairs, visits } = records.data;
  const events = calendarEvents(repairs, visits);
  const late = overdue(events, today);
  const on = (day: string) => events.filter((event) => event.day === day);
  const where = (repairId: string) => {
    const repair = repairs.find((r) => r.id === repairId);
    const property = properties.find((p) => p.id === repair?.property_id)?.name ?? "Property";
    const unit = units.find((u) => u.id === repair?.unit_id)?.label;
    return unit ? `${property}, ${unit}` : property;
  };
  const step = (direction: 1 | -1) =>
    setSelected(view === "month" ? addMonths(selected, direction) : addDays(selected, direction * (view === "week" ? 7 : 1)));
  const heading =
    view === "month"
      ? label(selected, { month: "long", year: "numeric" })
      : view === "week"
        ? `${label(weekOf(selected)[0], { month: "short", day: "numeric" })} – ${label(weekOf(selected)[6], { month: "short", day: "numeric", year: "numeric" })}`
        : label(selected, { weekday: "long", month: "long", day: "numeric" });

  const list = (day: string) => (
    <ul className="space-y-2">
      {on(day).map((event) => (
        <li key={event.key}>
          <Link href={href(event)} className={`block rounded-lg px-3 py-2 text-[13.5px] hover:opacity-80 ${tone(event, today)}`}>
            <strong>{event.time ?? "Wanted date"}</strong> · {event.title}
            <span className="block text-[12.5px]">
              {where(event.repairId)}
              {event.provider ? ` · ${event.provider}` : event.kind === "wanted" && !event.done ? " · no visit booked yet" : ""}
            </span>
          </Link>
        </li>
      ))}
      {on(day).length === 0 ? <li className="text-[13px] text-[#5B6880]">Nothing planned.</li> : null}
    </ul>
  );

  return (
    <>
      <PageHeader title="Calendar" subtitle="Visits, planned work and anything overdue." />

      {late.length > 0 ? (
        <Card title={`Overdue (${late.length})`}>
          <ul className="space-y-1.5 text-[13.5px]">
            {late.map((event) => (
              <li key={event.key}>
                <Link href={href(event)} className="font-bold text-[#B42318] hover:underline">{event.title}</Link>
                <span className="text-[#475569]"> · {where(event.repairId)} · was {label(event.day, { month: "short", day: "numeric" })}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button type="button" aria-label="Earlier" onClick={() => step(-1)} className={quietButton}><ChevronLeft className="h-4 w-4" aria-hidden="true" /></button>
        <button type="button" aria-label="Later" onClick={() => step(1)} className={quietButton}><ChevronRight className="h-4 w-4" aria-hidden="true" /></button>
        <button type="button" onClick={() => setSelected(today)} className={quietButton}>Today</button>
        <strong className="mx-2 font-display text-[17px]">{heading}</strong>
        <span className="ml-auto flex gap-1">
          {(["month", "week", "day"] as View[]).map((option) => (
            <button key={option} type="button" aria-pressed={view === option} onClick={() => setView(option)} className={quietButton + (view === option ? " !border-[#D9560B] !bg-[#D9560B] !text-white" : "")}>
              {option === "month" ? "Month" : option === "week" ? "Week" : "Day"}
            </button>
          ))}
        </span>
      </div>

      {view === "month" ? (
        <>
          <div className="mb-4 overflow-hidden rounded-2xl border border-[#E4E9F1] bg-white shadow-sm">
            <div className="grid grid-cols-7 border-b border-[#E4E9F1] text-center text-[12px] font-bold text-[#5B6880]">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="py-2">{day}</span>)}
            </div>
            <div className="grid grid-cols-7">
              {monthGrid(selected).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelected(day)}
                  aria-label={`${label(day, { month: "long", day: "numeric" })}, ${on(day).length} planned`}
                  aria-pressed={day === selected}
                  className={`flex min-h-[72px] min-w-0 flex-col items-stretch gap-1 border-b border-r border-[#EDF1F7] p-1 text-left sm:min-h-[96px] ${day.slice(0, 7) === selected.slice(0, 7) ? "" : "bg-[#F7F9FC] text-[#9AA6B8]"} ${day === selected ? "ring-2 ring-inset ring-[#D9560B]" : ""}`}
                >
                  <span className={`text-[12.5px] font-bold ${day === today ? "self-start rounded-full bg-[#0F2447] px-1.5 text-white" : ""}`}>{Number(day.slice(8))}</span>
                  {on(day).slice(0, 2).map((event) => (
                    <span key={event.key} className={`truncate rounded px-1 text-[11px] ${tone(event, today)}`}>{event.title}</span>
                  ))}
                  {on(day).length > 2 ? <span className="text-[11px]">+{on(day).length - 2} more</span> : null}
                </button>
              ))}
            </div>
          </div>
          <Card title={label(selected, { weekday: "long", month: "long", day: "numeric" })}>{list(selected)}</Card>
        </>
      ) : view === "week" ? (
        weekOf(selected).map((day) => (
          <Card key={day} title={label(day, { weekday: "long", month: "short", day: "numeric" })}>{list(day)}</Card>
        ))
      ) : (
        <Card title="Planned">{list(selected)}</Card>
      )}
      {access.run ? <Repeats organizationId={organization.id} properties={properties} units={units} /> : null}
      <p className="text-[12.5px] text-[#475569]">
        Teal is a booked visit, yellow is a wanted date with no visit yet, red is overdue and green is done. Professionals book the times.
      </p>
    </>
  );
}
