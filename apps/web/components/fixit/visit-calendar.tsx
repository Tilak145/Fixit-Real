"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { dayKey, monthGrid } from "@/lib/visit-slots";

export interface CalendarVisit {
  id: string;
  title: string;
  customer_name: string;
  city: string;
  scheduled_for: string;
  status: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function timeOf(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

/**
 * The pro's visits laid out on a month. Tapping a day lists that day's visits.
 * It only shows what is already booked; new visits are booked from a job with
 * "Schedule visit", which suggests the next free time.
 */
export function VisitCalendar({ visits }: { visits: CalendarVisit[] }) {
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [picked, setPicked] = useState<string>(dayKey(today));
  const weeks = useMemo(() => monthGrid(cursor.getFullYear(), cursor.getMonth(), visits), [cursor, visits]);
  const selected = weeks.flat().find((day) => day.key === picked);
  const step = (by: number) => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + by, 1));

  return (
    <div data-testid="visit-calendar">
      <div className="mb-3 flex items-center justify-between">
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label="Previous month"
          className="rounded-md border border-border p-1.5 hover:border-primary"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <strong className="font-display text-[15px]">
          {cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </strong>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label="Next month"
          className="rounded-md border border-border p-1.5 hover:border-primary"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-muted-foreground">
        {WEEKDAYS.map((name) => (
          <span key={name}>{name}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {weeks.flat().map((day) => {
          const isToday = day.key === dayKey(today);
          const isPicked = day.key === picked;
          return (
            <button
              key={day.key}
              type="button"
              onClick={() => setPicked(day.key)}
              aria-label={`${day.date.toDateString()}, ${day.items.length} visit${day.items.length === 1 ? "" : "s"}`}
              aria-pressed={isPicked}
              className={
                "flex min-h-[52px] flex-col items-center rounded-md border p-1 text-[12.5px] " +
                (isPicked ? "border-primary bg-[#E9F1FB] " : "border-border ") +
                (day.inMonth ? "" : "opacity-40 ") +
                (isToday ? "font-bold " : "")
              }
            >
              <span>{day.date.getDate()}</span>
              {day.items.length > 0 ? (
                <span className="mt-0.5 rounded-full bg-primary px-1.5 text-[10.5px] font-bold text-white">
                  {day.items.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="mt-3 border-t border-border pt-3 text-[13px]" aria-live="polite">
        {!selected || selected.items.length === 0 ? (
          <p className="text-muted-foreground">Nothing booked on this day.</p>
        ) : (
          <ul className="space-y-2">
            {selected.items.map((visit) => (
              <li key={visit.id}>
                <strong>{timeOf(visit.scheduled_for)}</strong> · {visit.title} · {visit.customer_name} · {visit.city}
                {visit.status === "completed" ? <span className="ml-1 text-[#2E9E4F]">· done</span> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
