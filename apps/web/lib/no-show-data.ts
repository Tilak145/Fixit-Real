// Missed-visit reports. Every read and write goes through a database function
// that checks who is asking.
import { requireSupabase } from "@/lib/supabase";

function check(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function myNoShowReports(): Promise<Array<{ appointment_id: string; status: string }>> {
  const { data, error } = await requireSupabase().rpc("my_no_show_reports");
  check(error);
  return (data ?? []) as Array<{ appointment_id: string; status: string }>;
}

export async function reportNoShow(appointmentId: string, note: string): Promise<void> {
  check((await requireSupabase().rpc("report_no_show", { p_appointment: appointmentId, p_note: note })).error);
}

export interface NoShowAboutMe {
  id: string;
  visit_at: string;
  note: string | null;
  pro_reply: string | null;
  status: string;
}

export async function noShowsAboutMe(): Promise<NoShowAboutMe[]> {
  const { data, error } = await requireSupabase().rpc("no_shows_about_me");
  check(error);
  return (data ?? []) as NoShowAboutMe[];
}

export async function replyNoShow(reportId: string, reply: string): Promise<void> {
  check((await requireSupabase().rpc("reply_no_show", { p_report: reportId, p_reply: reply })).error);
}

export interface StaffNoShow extends NoShowAboutMe {
  business_name: string;
  customer_name: string;
  city: string;
  created_at: string;
  confirmed_before: number;
}

export async function staffNoShowReports(): Promise<StaffNoShow[]> {
  const { data, error } = await requireSupabase().rpc("staff_no_show_reports");
  check(error);
  return (data ?? []) as StaffNoShow[];
}

export async function decideNoShow(reportId: string, confirm: boolean): Promise<void> {
  check((await requireSupabase().rpc("decide_no_show", { p_report: reportId, p_confirm: confirm })).error);
}
