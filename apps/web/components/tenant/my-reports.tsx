"use client";

// The tenant's side: report a problem and follow it.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarDays, ChevronDown, ChevronRight, Droplet, Hammer, MessageSquare, Plus, Thermometer, Wrench, Zap } from "lucide-react";
import { listCategories } from "@/components/manage/repair-data";
import { Card, EmptyState, ErrorState, field, Loading, primaryButton, quietButton, fileInput } from "@/components/manage/ui";
import { ReportThread } from "@/components/tenant/report-thread";
import { confirmReport, myReports, reportProblem, withdrawReport, type MyReport } from "@/components/tenant/reports-data";
import { REPORT_FILE_TYPES, REPORT_STEPS, reportFileProblem, reportState, reportStep } from "@/lib/tenant-report";

const when = (value: string) =>
  new Date(value).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

export function MyReports({ homes }: { homes: Array<{ id: string; property_name: string; unit_label: string | null }> }) {
  const queryClient = useQueryClient();
  const reports = useQuery({ queryKey: ["tenant", "reports"], queryFn: myReports, refetchInterval: 5_000 });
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
        <button
          type="button"
          onClick={() => { setOpen(true); setNote(null); }}
          className="mb-4 flex w-full items-center gap-3.5 rounded-2xl bg-[#D9560B] p-4 text-left text-white shadow-sm outline-none transition-colors hover:bg-[#C14B08] focus-visible:ring-2 focus-visible:ring-[#F26B1D] focus-visible:ring-offset-2"
        >
          <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-white/20">
            <Plus className="h-6 w-6" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <strong className="block text-[16px]">Report a problem</strong>
            <span className="block text-[13px] text-white/85">A leak, no heat, a broken door and more</span>
          </span>
          <ChevronRight className="h-5 w-5 flex-none" aria-hidden="true" />
        </button>
      )}
      {note ? <p role="status" className="mb-4 rounded-xl border border-[#BFE3C9] bg-[#EFFAF2] px-4 py-3 text-center text-[13.5px] font-bold text-[#136C34]">{note}</p> : null}

      <h2 className="mb-2 mt-6 font-display text-[19px] font-bold">Your reports</h2>
      {reports.isPending ? <Loading label="Loading…" /> : null}
      {reports.isError ? <ErrorState message={(reports.error as Error).message} onRetry={() => reports.refetch()} /> : null}
      {reports.data && reports.data.length === 0 ? (
        <EmptyState title="Nothing reported yet" body="When something breaks, press Report a problem and follow it here." />
      ) : null}
      <ul className="space-y-3">
        {(reports.data ?? []).map((report) => (
          <MyReportRow key={report.id} report={report} onChanged={refresh} />
        ))}
      </ul>

      <p className="mt-5 flex items-start gap-2 rounded-xl border border-[#F3B9B5] bg-[#FFF6F5] p-3 text-[13px] text-[#8F1D14]">
        <AlertTriangle className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
        <span>Fire, a gas smell or anyone in danger? Leave and call 911 first, then call your landlord.</span>
      </p>
    </>
  );
}

const ICONS: Record<string, typeof Wrench> = { plumbing: Droplet, electrical: Zap, hvac: Thermometer, handyman: Hammer };

function tone(report: MyReport): string {
  const step = reportStep(report);
  if (step === null) return "bg-[#F1F1F1] text-[#555555]";
  if (step === 4) return "bg-[#DCF3E2] text-[#136C34]";
  if (step === 3) return "bg-[#E0F4F4] text-[#0B6366]";
  if (step === 2) return "bg-[#E3EEFD] text-[#1457C0]";
  return "bg-[#FFF4D6] text-[#7A5200]";
}

/** Where a report has got to, as four steps. */
function Progress({ step }: { step: number }) {
  return (
    <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label={`Progress: ${REPORT_STEPS[step - 1]}`}>
      {REPORT_STEPS.map((name, index) => (
        <li key={name}>
          <span className={`block h-1.5 rounded-full ${index < step ? (step === 4 ? "bg-[#2F9E57]" : "bg-[#F26B1D]") : "bg-[#E4E9F1]"}`} />
          <span className={`mt-1 block text-[11.5px] ${index < step ? "font-bold text-[#0B1B33]" : "text-[#7A869C]"}`}>{name}</span>
        </li>
      ))}
    </ol>
  );
}

function MyReportRow({ report, onChanged }: { report: MyReport; onChanged: () => void }) {
  const [open, setOpen] = useState(false);
  const withdraw = useMutation({ mutationFn: () => withdrawReport(report.id), onSettled: onChanged });
  const confirm = useMutation({ mutationFn: (fixed: boolean) => confirmReport(report.id, fixed), onSettled: onChanged });
  const done = report.status === "approved" && report.repair_status === "completed";
  const step = reportStep(report);
  const Icon = ICONS[report.category_slug] ?? Wrench;

  return (
    <li className="rounded-2xl border border-[#E4E9F1] bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span className={`grid h-11 w-11 flex-none place-items-center rounded-full ${report.urgent && !done ? "bg-[#FDE7E7] text-[#B42318]" : "bg-[#EEF2F9] text-[#33466B]"}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <strong className="block break-words text-[15px] leading-snug">{report.title}</strong>
          <span className="mt-0.5 block text-[12.5px] text-[#5B6880]">
            Reported {new Date(report.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            {report.urgent ? <span className="ml-1.5 font-bold text-[#B42318]">• Urgent</span> : null}
          </span>
          <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-[12px] font-bold ${tone(report)}`}>{reportState(report)}</span>
        </div>
      </div>

      {step === null ? null : <Progress step={step} />}

      {report.status === "declined" && report.decline_reason ? <p className="mt-3 rounded-lg bg-[#F3F6FB] p-2.5 text-[13px]">Reason: {report.decline_reason}</p> : null}
      {report.visit_at && !done ? (
        <p className="mt-3 flex items-start gap-2.5 rounded-lg bg-[#E0F4F4] p-3 text-[13.5px] text-[#0B4F52]">
          <CalendarDays className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
          <span>
            <strong className="block">Visit: {when(report.visit_at)}</strong>
            {report.pro_name ? <span className="block">{report.pro_name}</span> : null}
          </span>
        </p>
      ) : report.pro_name ? (
        <p className="mt-3 text-[13px] text-[#475569]">Professional: <strong className="text-[#0B1B33]">{report.pro_name}</strong></p>
      ) : null}

      {done && report.confirmed_fixed === null ? (
        <div className="mt-3 rounded-lg border border-[#F0DCB6] bg-[#FFF7EC] p-3">
          <p className="mb-2 text-[14px] font-bold">Is it fixed?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={confirm.isPending} className={primaryButton} onClick={() => confirm.mutate(true)}>Yes, it works</button>
            <button type="button" disabled={confirm.isPending} className={quietButton} onClick={() => confirm.mutate(false)}>No, still a problem</button>
          </div>
        </div>
      ) : null}
      {done && report.confirmed_fixed !== null ? (
        <p className="mt-3 text-[13px] text-[#475569]">{report.confirmed_fixed ? "You confirmed it is fixed." : "You said it is still a problem. Send your landlord a message below."}</p>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="mt-3 flex w-full items-center justify-between border-t border-[#EDF1F7] pt-3 text-[13.5px] font-bold text-[#1457C0]"
      >
        <span className="flex items-center gap-1.5">
          <MessageSquare className="h-4 w-4" aria-hidden="true" /> Details and messages
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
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
            className={fileInput}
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
