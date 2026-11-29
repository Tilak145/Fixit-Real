"use client";

// The tenant's side: report a problem and follow it.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listCategories } from "@/components/manage/repair-data";
import { Card, ErrorState, field, Loading, primaryButton, quietButton } from "@/components/manage/ui";
import { ReportThread } from "@/components/tenant/report-thread";
import { confirmReport, myReports, reportProblem, withdrawReport, type MyReport } from "@/components/tenant/reports-data";
import { REPORT_FILE_TYPES, reportFileProblem, reportState } from "@/lib/tenant-report";

const when = (value: string) =>
  new Date(value).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function MyReports({ homes }: { homes: Array<{ id: string; property_name: string; unit_label: string | null }> }) {
  const queryClient = useQueryClient();
  const reports = useQuery({ queryKey: ["tenant", "reports"], queryFn: myReports, refetchInterval: 20_000 });
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["tenant", "reports"] });

  return (
    <>
      {open ? (
        <ReportForm
          homes={homes}
          onCancel={() => setOpen(false)}
          onSent={async (failed) => {
            setOpen(false);
            setNote(failed ? `Sent, but ${failed} file(s) did not upload.` : "Sent. Your landlord will answer here.");
            await refresh();
          }}
        />
      ) : (
        <button type="button" onClick={() => { setOpen(true); setNote(null); }} className={primaryButton + " mb-4 w-full"}>
          Report a problem
        </button>
      )}
      {note ? <p role="status" className="mb-3 text-center text-[13.5px] font-bold text-[#2E7D32]">{note}</p> : null}

      <Card title="Your reports">
        {reports.isPending ? <Loading label="Loading…" /> : null}
        {reports.isError ? <ErrorState message={(reports.error as Error).message} onRetry={() => reports.refetch()} /> : null}
        {reports.data && reports.data.length === 0 ? <p className="text-[13.5px] text-[#475569]">Nothing reported yet.</p> : null}
        <ul className="divide-y divide-[#EDF1F7]">
          {(reports.data ?? []).map((report) => (
            <MyReportRow key={report.id} report={report} onChanged={refresh} />
          ))}
        </ul>
      </Card>
    </>
  );
}

function MyReportRow({ report, onChanged }: { report: MyReport; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const withdraw = useMutation({ mutationFn: () => withdrawReport(report.id), onSettled: onChanged });
  const confirm = useMutation({ mutationFn: (fixed: boolean) => confirmReport(report.id, fixed), onSettled: onChanged });
  const done = report.status === "approved" && report.repair_status === "completed";

  return (
    <li className="py-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full text-left">
        <strong className="block text-[14.5px]">{report.urgent ? "Urgent: " : ""}{report.title}</strong>
        <span className="block text-[13px] font-bold text-[#1457C0]">{reportState(report)}</span>
      </button>
      {report.status === "declined" && report.decline_reason ? <p className="text-[13px]">Reason: {report.decline_reason}</p> : null}
      {report.pro_name ? <p className="text-[13px]">Professional: {report.pro_name}</p> : null}
      {report.visit_at ? <p className="text-[13px]">Visit: {when(report.visit_at)}</p> : null}
      {done && report.confirmed_fixed === null ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[13.5px]">
          Is it fixed?
          <button type="button" disabled={confirm.isPending} className={quietButton} onClick={() => confirm.mutate(true)}>Yes</button>
          <button type="button" disabled={confirm.isPending} className={quietButton} onClick={() => confirm.mutate(false)}>No, still a problem</button>
        </div>
      ) : null}
      {done && report.confirmed_fixed !== null ? (
        <p className="text-[13px]">{report.confirmed_fixed ? "You confirmed it is fixed." : "You said it is still a problem. Send your landlord a message below."}</p>
      ) : null}
      {open ? (
        <>
          <p className="mt-2 whitespace-pre-wrap break-words text-[13.5px] text-[#475569]">{report.description}</p>
          <ReportThread reportId={report.id} side="tenant" />
          {report.status === "waiting" ? (
            <button type="button" disabled={withdraw.isPending} className={quietButton + " mt-2"} onClick={() => withdraw.mutate()}>
              Withdraw this report
            </button>
          ) : null}
        </>
      ) : null}
      {withdraw.error || confirm.error ? <p role="alert" className="mt-1 text-[13px] text-[#B42318]">{((withdraw.error ?? confirm.error) as Error).message}</p> : null}
    </li>
  );
}

function ReportForm({
  homes,
  onCancel,
  onSent,
}: {
  homes: Array<{ id: string; property_name: string; unit_label: string | null }>;
  onCancel: () => void;
  onSent: (failed: number) => void;
}) {
  const categories = useQuery({ queryKey: ["tenant", "categories"], queryFn: listCategories, staleTime: 5 * 60_000 });
  const [input, setInput] = useState({ membershipId: homes[0].id, category: "", title: "", description: "", urgent: false, availability: "" });
  const [files, setFiles] = useState<File[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const send = useMutation({ mutationFn: () => reportProblem(input, files), onSuccess: (result) => onSent(result.failed) });
  const set = (patch: Partial<typeof input>) => setInput((current) => ({ ...current, ...patch }));

  return (
    <Card title="Report a problem">
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          send.mutate();
        }}
      >
        {homes.length > 1 ? (
          <label className="block text-[13px] font-bold">
            Which home
            <select value={input.membershipId} onChange={(e) => set({ membershipId: e.target.value })} className={field}>
              {homes.map((home) => (
                <option key={home.id} value={home.id}>{home.property_name}{home.unit_label ? `, ${home.unit_label}` : ""}</option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="block text-[13px] font-bold">
          What kind of problem
          <select required value={input.category} onChange={(e) => set({ category: e.target.value })} className={field}>
            <option value="" disabled>Choose one</option>
            {(categories.data ?? []).map((category) => <option key={category.slug} value={category.slug}>{category.name}</option>)}
          </select>
        </label>
        <label className="block text-[13px] font-bold">
          Short title
          <input required minLength={3} maxLength={150} placeholder="For example: Kitchen sink is leaking" value={input.title} onChange={(e) => set({ title: e.target.value })} className={field} />
        </label>
        <label className="block text-[13px] font-bold">
          What is wrong
          <textarea required minLength={5} maxLength={5000} rows={4} value={input.description} onChange={(e) => set({ description: e.target.value })} className={field + " h-auto py-2"} />
        </label>
        <label className="block text-[13px] font-bold">
          When someone is home (optional)
          <input maxLength={500} placeholder="For example: weekdays after 3pm" value={input.availability} onChange={(e) => set({ availability: e.target.value })} className={field} />
        </label>
        <label className="flex items-start gap-2 text-[13.5px]">
          <input type="checkbox" checked={input.urgent} onChange={(e) => set({ urgent: e.target.checked })} className="mt-1" />
          <span><strong>Urgent</strong> (for example a flood, no heat or no power)</span>
        </label>
        {input.urgent ? (
          <p className="rounded-lg bg-[#FFF6F5] p-2.5 text-[13px] text-[#B42318]">
            If anyone is in danger, there is a fire or you smell gas, leave and call 911 first. Then call your landlord.
          </p>
        ) : null}
        <label className="block text-[13px] font-bold">
          Photos or short video (optional)
          <input
            type="file"
            multiple
            accept={REPORT_FILE_TYPES.join(",")}
            onChange={(event) => {
              const chosen = Array.from(event.target.files ?? []).slice(0, 5);
              setProblem(chosen.map(reportFileProblem).find(Boolean) ?? null);
              setFiles(chosen.filter((file) => !reportFileProblem(file)));
            }}
            className="mt-1 block w-full text-[13px] font-normal"
          />
        </label>
        {problem || send.isError ? <p role="alert" className="text-[13.5px] text-[#B42318]">{problem ?? (send.error as Error).message}</p> : null}
        <div className="flex gap-2">
          <button type="submit" disabled={send.isPending} className={primaryButton}>{send.isPending ? "Sending…" : "Send to my landlord"}</button>
          <button type="button" onClick={onCancel} className={quietButton}>Cancel</button>
        </div>
      </form>
    </Card>
  );
}
