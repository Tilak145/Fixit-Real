"use client";

// "My pro didn't show up": the customer's report, and the professional's reply.
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { canReportNoShow, noShowForCustomer } from "@/lib/no-show";
import { myNoShowReports, noShowsAboutMe, replyNoShow, reportNoShow, type NoShowAboutMe } from "@/lib/no-show-data";

const box = "w-full rounded-md border border-input bg-input p-3 text-sm outline-none ring-ring focus:ring-2";
const when = (value: string) =>
  new Date(value).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

/** Sits under one of the customer's visits. */
export function NoShowReport({ visit }: { visit: { id: string; scheduled_for: string; status: string } }) {
  const queryClient = useQueryClient();
  const reports = useQuery({ queryKey: ["my-no-shows"], queryFn: myNoShowReports, retry: false });
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const send = useMutation({
    mutationFn: () => reportNoShow(visit.id, note),
    onSuccess: async () => {
      setOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["my-no-shows"] });
    },
  });
  const mine = reports.data?.find((report) => report.appointment_id === visit.id);

  if (mine) {
    return (
      <p className="w-full text-[12.5px] text-muted-foreground">
        {noShowForCustomer(mine.status)}{" "}
        {mine.status !== "dismissed" ? (
          <Link href="/request" className="font-bold text-primary hover:underline">Post the job again</Link>
        ) : null}
      </p>
    );
  }
  if (!reports.isSuccess || !canReportNoShow(visit, new Date())) return null;
  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="w-full text-left text-[13px] font-bold text-destructive hover:underline">
        My pro didn&apos;t show up
      </button>
    );
  }
  return (
    <form
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault();
        send.mutate();
      }}
    >
      <textarea aria-label="What happened" rows={2} maxLength={1000} placeholder="What happened? (optional)" value={note} onChange={(e) => setNote(e.target.value)} className={box} />
      <p className="my-1 text-[12px] text-muted-foreground">FixIt checks every report before it counts. The professional can give their side.</p>
      <span className="flex gap-2">
        <Button type="submit" size="sm" disabled={send.isPending}>{send.isPending ? "Sending…" : "Report no-show"}</Button>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
      </span>
      {send.isError ? <p role="alert" className="mt-1 text-[13px] text-destructive">{(send.error as Error).message}</p> : null}
    </form>
  );
}

/** For the professional's Jobs page. Shows nothing when there are no reports. */
export function NoShowsAboutMe() {
  const reports = useQuery({ queryKey: ["no-shows-about-me"], queryFn: noShowsAboutMe, retry: false });
  if (!reports.data || reports.data.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <h2 className="mb-1 font-display text-lg font-semibold">Missed-visit reports</h2>
      <p className="mb-3 text-[13px] text-muted-foreground">Nothing counts against you unless FixIt confirms it.</p>
      <ul className="space-y-4">
        {reports.data.map((report) => <AboutMeRow key={report.id} report={report} />)}
      </ul>
    </div>
  );
}

function AboutMeRow({ report }: { report: NoShowAboutMe }) {
  const queryClient = useQueryClient();
  const [reply, setReply] = useState("");
  const send = useMutation({
    mutationFn: () => replyNoShow(report.id, reply),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["no-shows-about-me"] }),
  });
  const state = report.status === "confirmed" ? "Confirmed" : report.status === "dismissed" ? "Dismissed" : "FixIt is checking";
  return (
    <li className="text-sm">
      <strong>Visit {when(report.visit_at)}</strong> · {state}
      {report.note ? <p className="text-muted-foreground">Customer: {report.note}</p> : null}
      {report.pro_reply ? <p className="text-muted-foreground">Your reply: {report.pro_reply}</p> : null}
      {report.status === "open" && !report.pro_reply ? (
        <form
          className="mt-2"
          onSubmit={(event) => {
            event.preventDefault();
            send.mutate();
          }}
        >
          <textarea aria-label="Your side" rows={2} maxLength={1000} placeholder="Your side of what happened" value={reply} onChange={(e) => setReply(e.target.value)} className={box} />
          <Button type="submit" size="sm" className="mt-1" disabled={send.isPending || reply.trim().length < 3}>
            {send.isPending ? "Sending…" : "Send reply"}
          </Button>
          {send.isError ? <p role="alert" className="mt-1 text-[13px] text-destructive">{(send.error as Error).message}</p> : null}
        </form>
      ) : null}
    </li>
  );
}
