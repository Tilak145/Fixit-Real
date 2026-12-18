"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, Gift } from "lucide-react";

import { getMyInviteSummary } from "@/lib/fixit";
import { inviteMessage, inviteProgress, monthsLine } from "@/lib/invites";

/** A pro's own invite code, and how far they are toward a free month. */
export function InvitePanel() {
  const summary = useQuery({ queryKey: ["my-invites"], queryFn: getMyInviteSummary, staleTime: 60_000 });
  const [copied, setCopied] = useState<"code" | "message" | null>(null);

  if (summary.isLoading) return <p className="text-[13px] text-muted-foreground">Loading…</p>;
  if (summary.isError || !summary.data) {
    return <p className="text-[13px] text-muted-foreground">Your invite code could not be loaded right now.</p>;
  }
  const s = summary.data;
  const progress = inviteProgress(s);
  const months = monthsLine(s);
  const site = typeof window === "undefined" ? "" : window.location.origin;

  async function copy(kind: "code" | "message", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      /* The text is on screen to select by hand. */
    }
  }

  return (
    <div data-testid="invite-panel">
      <p className="text-[13px] text-muted-foreground">
        Know another pro who should be on FixIt? Give them your code. When they finish their first job through FixIt, it
        counts.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-2 rounded-lg border border-dashed border-primary bg-[#E9F1FB] px-4 py-2 font-display text-[18px] font-bold tracking-wider text-primary">
          <Gift className="h-4 w-4" aria-hidden="true" />
          <span data-testid="invite-code">{s.code}</span>
        </span>
        <button
          type="button"
          onClick={() => void copy("code", s.code)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-bold hover:border-primary"
        >
          {copied === "code" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied === "code" ? "Copied" : "Copy code"}
        </button>
        <button
          type="button"
          onClick={() => void copy("message", inviteMessage(s.code, site))}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-3 text-[13px] font-bold hover:border-primary"
        >
          {copied === "message" ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
          {copied === "message" ? "Copied" : "Copy a message to send"}
        </button>
      </div>
      <div className="mt-4">
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-bold">
            {progress.toward} of {progress.of}
          </span>
          <span className="text-muted-foreground">free months earned: {s.months_earned} of {s.months_cap}</span>
        </div>
        <div
          className="mt-1 h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-valuenow={progress.toward}
          aria-valuemin={0}
          aria-valuemax={progress.of}
        >
          <div className="h-full rounded-full bg-[#2E9E4F]" style={{ width: `${progress.percent}%` }} />
        </div>
        <p className="mt-2 text-[12.5px] text-muted-foreground">{progress.headline}</p>
        {progress.waiting > 0 ? (
          <p className="mt-1 text-[12.5px] text-muted-foreground">
            {progress.waiting} more {progress.waiting === 1 ? "pro has" : "pros have"} joined with your code and
            {progress.waiting === 1 ? " has" : " have"} not finished a job yet.
          </p>
        ) : null}
        {months ? <p className="mt-2 text-[12.5px] font-bold text-[#2E9E4F]">{months}</p> : null}
      </div>
    </div>
  );
}
