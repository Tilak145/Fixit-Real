"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";

import { formatCents } from "@/lib/commission";
import { WIN_RATE_DAYS, type Growth } from "@/lib/growth";

function Change({ value, label }: { value: number | null; label: string }) {
  if (value === null) {
    return <span className="text-[12px] text-muted-foreground">{label}: new this month</span>;
  }
  const Icon = value > 0 ? ArrowUpRight : value < 0 ? ArrowDownRight : Minus;
  const tone = value > 0 ? "text-[#2E9E4F]" : value < 0 ? "text-[#D93025]" : "text-muted-foreground";
  return (
    <span className={"inline-flex items-center gap-0.5 text-[12px] font-bold " + tone}>
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {value > 0 ? "+" : ""}
      {value}% vs last month
    </span>
  );
}

/** A pro's month-on-month movement, win rate and six months of bookings. */
export function GrowthPanel({ growth }: { growth: Growth }) {
  if (!growth.enoughHistory) {
    return (
      <p className="text-[13px] text-muted-foreground" data-testid="growth-empty">
        We&apos;ll show your growth once you have a full month of history. Keep sending prices and it will fill in.
      </p>
    );
  }
  const peak = Math.max(...growth.months.map((month) => month.cents), 1);
  return (
    <div data-testid="growth-panel">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="text-[12.5px] text-muted-foreground">Booked this month</dt>
          <dd className="font-display text-[22px] font-bold tabular-nums">{formatCents(growth.thisMonth.cents)}</dd>
          <Change value={growth.centsChange} label="Money" />
        </div>
        <div>
          <dt className="text-[12.5px] text-muted-foreground">Prices accepted this month</dt>
          <dd className="font-display text-[22px] font-bold tabular-nums">{growth.thisMonth.count}</dd>
          <Change value={growth.countChange} label="Accepted" />
        </div>
      </dl>
      <p className="mt-3 text-[13px]" data-testid="growth-win-rate">
        {growth.win.percent === null
          ? "No prices sent in the last " + WIN_RATE_DAYS + " days yet."
          : `You were chosen on ${growth.win.chosen} of your ${growth.win.total} prices in the last ${WIN_RATE_DAYS} days (${growth.win.percent}%).`}
      </p>
      <div className="mt-4" role="img" aria-label={"Money booked per month: " + growth.months.map((m) => `${m.label} ${formatCents(m.cents)}`).join(", ")}>
        <div className="flex h-[96px] items-end gap-2">
          {growth.months.map((month) => (
            <div key={month.label + month.start.getTime()} className="flex flex-1 flex-col items-center justify-end">
              <span className="mb-1 text-[10.5px] tabular-nums text-muted-foreground">
                {month.cents > 0 ? formatCents(month.cents) : ""}
              </span>
              <span
                className="w-full rounded-t bg-primary/80"
                style={{ height: month.cents > 0 ? Math.max(4, Math.round((month.cents / peak) * 64)) : 2 }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-2">
          {growth.months.map((month) => (
            <span key={month.label + month.start.getTime()} className="flex-1 text-center text-[11px] font-bold text-muted-foreground">
              {month.label}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-3 text-[11.5px] leading-relaxed text-muted-foreground">
        Prices customers accepted, by the month they accepted. Customers pay you directly, so this is not money received.
        A price the customer moved away from stops counting.
      </p>
    </div>
  );
}
