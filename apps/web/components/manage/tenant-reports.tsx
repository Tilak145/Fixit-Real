"use client";

// The landlord's side: approve or decline what tenants report.
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, field, primaryButton, quietButton } from "@/components/manage/ui";
import { ReportThread } from "@/components/tenant/report-thread";
import { decideReport, listReports, type OwnerReport } from "@/components/tenant/reports-data";
import { reportState } from "@/lib/tenant-report";

export const reportsQuery = (organizationId: string) => ({
  queryKey: ["manage", "reports", organizationId],
  queryFn: () => listReports(organizationId),
  refetchInterval: 20_000,
});

export function TenantReports({
  organizationId,
  who,
}: {
  organizationId: string;
  /** The tenant and home a report came from. */
  who: (report: OwnerReport) => string;
}) {
  const reports = useQuery(reportsQuery(organizationId));
  const rows = [...(reports.data ?? [])].sort(
    (a, b) => Number(b.status === "waiting") - Number(a.status === "waiting") || Number(b.urgent) - Number(a.urgent),
  );
  return (
    <Card title="Reports from tenants">
      {reports.isError ? <p role="alert" className="text-[13.5px] text-[#B42318]">{(reports.error as Error).message}</p> : null}
      {rows.length === 0 ? <p className="text-[13.5px] text-[#475569]">Nothing reported yet.</p> : null}
      <ul className="divide-y divide-[#EDF1F7]">
        {rows.map((report) => <Row key={report.id} report={report} who={who(report)} />)}
      </ul>
    </Card>
  );
}

function Row({ report, who }: { report: OwnerReport; who: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const decide = useMutation({
    mutationFn: (approve: boolean) => decideReport(report.id, approve, reason),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["manage"] }),
  });

  return (
    <li className="py-3">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full text-left">
        <strong className="block text-[14.5px]">
          {report.urgent ? <span className="mr-2 rounded bg-[#B42318] px-1.5 py-0.5 text-[11px] text-white">URGENT</span> : null}
          {report.title}
        </strong>
        <span className="block text-[13px] text-[#475569]">{who}</span>
        <span className="block text-[13px] font-bold text-[#1457C0]">{reportState(report)}</span>
      </button>
      {report.confirmed_fixed === true ? <p className="text-[13px] text-[#2E7D32]">Tenant confirmed it is fixed.</p> : null}
      {report.confirmed_fixed === false ? <p className="text-[13px] font-bold text-[#B42318]">Tenant says it is still a problem.</p> : null}

      {report.status === "waiting" ? (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" disabled={decide.isPending} className={primaryButton} onClick={() => decide.mutate(true)}>Approve</button>
          {declining ? (
            <>
              <input aria-label="Reason for declining" placeholder="Tell your tenant why" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={field.replace("mt-1 ", "") + " max-w-[260px]"} />
              <button type="button" disabled={decide.isPending || reason.trim().length < 3} className={quietButton} onClick={() => decide.mutate(false)}>Send decline</button>
            </>
          ) : (
            <button type="button" className={quietButton} onClick={() => setDeclining(true)}>Decline</button>
          )}
        </div>
      ) : null}
      {report.maintenance_request_id ? (
        <Link href={`/manage?view=repairs&repair=${report.maintenance_request_id}`} className="text-[13px] font-bold text-[#1457C0] hover:underline">
          Open the repair
        </Link>
      ) : null}
      {decide.error ? <p role="alert" className="mt-1 text-[13px] text-[#B42318]">{(decide.error as Error).message}</p> : null}

      {open ? (
        <>
          <p className="mt-2 whitespace-pre-wrap break-words text-[13.5px]">{report.description}</p>
          {report.availability ? <p className="text-[13px] text-[#475569]">Home: {report.availability}</p> : null}
          <ReportThread reportId={report.id} side="landlord" />
        </>
      ) : null}
    </li>
  );
}
