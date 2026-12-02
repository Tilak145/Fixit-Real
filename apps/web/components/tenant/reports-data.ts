// Tenant reports, their messages and photos. Every change goes through a database
// function that checks who is asking.
import { requireSupabase } from "@/lib/supabase";
import { readableError } from "@/lib/manage-model";
import type { ReportProgress } from "@/lib/tenant-report";

function check(error: { message: string } | null) {
  if (error) throw new Error(readableError(error.message));
}

export interface Report extends ReportProgress {
  id: string;
  category_slug: string;
  title: string;
  description: string;
  urgent: boolean;
  decline_reason: string | null;
  confirmed_fixed: boolean | null;
  created_at: string;
}

export interface MyReport extends Report {
  membership_id: string;
  pro_name: string | null;
  visit_at: string | null;
}

export interface OwnerReport extends Report {
  membership_id: string;
  property_id: string;
  unit_id: string | null;
  availability: string | null;
  maintenance_request_id: string | null;
}

export async function myReports(): Promise<MyReport[]> {
  const { data, error } = await requireSupabase().rpc("my_reports");
  check(error);
  return (data ?? []) as MyReport[];
}

export async function listReports(organizationId: string): Promise<OwnerReport[]> {
  const supabase = requireSupabase();
  const { data, error } = await supabase
    .from("tenant_reports")
    .select("id,membership_id,property_id,unit_id,category_slug,title,description,urgent,availability,status,decline_reason,maintenance_request_id,confirmed_fixed,created_at")
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(100);
  check(error);
  const rows = (data ?? []) as Array<Omit<OwnerReport, "repair_status">>;
  const repairs = rows.map((row) => row.maintenance_request_id).filter((id): id is string => Boolean(id));
  const status = new Map<string, string>();
  if (repairs.length > 0) {
    const read = await supabase.from("maintenance_requests").select("id,status").in("id", repairs);
    check(read.error);
    for (const row of read.data ?? []) status.set(row.id as string, row.status as string);
  }
  return rows.map((row) => ({ ...row, repair_status: row.maintenance_request_id ? status.get(row.maintenance_request_id) ?? null : null }));
}

export interface NewReport {
  membershipId: string;
  category: string;
  title: string;
  description: string;
  urgent: boolean;
  availability: string;
}

/** Saves the report, then its photos. Says how many photos did not upload. */
export async function reportProblem(input: NewReport, files: File[]): Promise<{ failed: number }> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc("report_problem", {
    p_membership: input.membershipId,
    p_category: input.category,
    p_title: input.title,
    p_description: input.description,
    p_urgent: input.urgent,
    p_availability: input.availability,
  });
  check(error);
  let failed = 0;
  for (const [index, file] of files.entries()) {
    const ending = /\.([a-z0-9]{2,5})$/iu.exec(file.name)?.[1]?.toLowerCase() ?? "jpg";
    const upload = await supabase.storage.from("tenant-files").upload(`${data as string}/${Date.now()}-${index}.${ending}`, file, { contentType: file.type });
    if (upload.error) failed += 1;
  }
  return { failed };
}

export async function reportFiles(reportId: string): Promise<Array<{ url: string; video: boolean }>> {
  const bucket = requireSupabase().storage.from("tenant-files");
  const { data, error } = await bucket.list(reportId, { limit: 10 });
  check(error);
  const paths = (data ?? []).map((file) => `${reportId}/${file.name}`);
  if (paths.length === 0) return [];
  const links = await bucket.createSignedUrls(paths, 3600);
  check(links.error);
  return (links.data ?? [])
    .filter((row) => row.signedUrl)
    .map((row) => ({ url: row.signedUrl!, video: /\.(mp4|mov)$/iu.test(row.path ?? "") }));
}

export interface ReportMessage {
  id: string;
  from_tenant: boolean;
  body: string;
  created_at: string;
}

export async function reportMessages(reportId: string): Promise<ReportMessage[]> {
  const { data, error } = await requireSupabase()
    .from("tenant_report_messages")
    .select("id,from_tenant,body,created_at")
    .eq("report_id", reportId)
    .order("created_at");
  check(error);
  return (data ?? []) as ReportMessage[];
}

export async function sendReportMessage(reportId: string, body: string): Promise<void> {
  check((await requireSupabase().rpc("send_report_message", { p_report: reportId, p_body: body })).error);
}

export async function withdrawReport(reportId: string): Promise<void> {
  check((await requireSupabase().rpc("withdraw_report", { p_report: reportId })).error);
}

export async function confirmReport(reportId: string, fixed: boolean): Promise<void> {
  check((await requireSupabase().rpc("confirm_report", { p_report: reportId, p_fixed: fixed })).error);
}

export async function decideReport(reportId: string, approve: boolean, reason?: string): Promise<void> {
  check((await requireSupabase().rpc("decide_report", { p_report: reportId, p_approve: approve, p_reason: reason ?? null })).error);
}
