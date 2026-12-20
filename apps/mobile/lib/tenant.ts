// The tenant side of property management: join a home with a code, report a
// problem, follow it and message the landlord. Every change goes through a
// database function that checks who is asking, the same ones the website uses.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireSupabase } from './supabase';
import type { ReportProgress } from './tenant-report';

function check(error: { message: string } | null) {
  if (error) {
    throw new Error(/permission denied for|jwt expired/iu.test(error.message) ? 'You are signed out. Please sign in again.' : error.message);
  }
}

/** A home as the tenant sees it. */
export interface Home {
  landlord_name: string;
  property_name: string;
  address: string;
  city: string;
  unit_label: string | null;
}

export interface Tenancy extends Home {
  id: string;
}

export interface MyReport extends ReportProgress {
  id: string;
  membership_id: string;
  category_slug: string;
  title: string;
  description: string;
  urgent: boolean;
  decline_reason: string | null;
  confirmed_fixed: boolean | null;
  created_at: string;
  pro_name: string | null;
  visit_at: string | null;
}

export interface ReportMessage {
  id: string;
  from_tenant: boolean;
  body: string;
  created_at: string;
}

// The code is remembered on the phone while the tenant signs up.
const KEY = 'fixit-tenant-invite';

export async function rememberInvite(code: string | null): Promise<void> {
  try {
    if (code) await AsyncStorage.setItem(KEY, code);
    else await AsyncStorage.removeItem(KEY);
  } catch {
    // If the phone refuses storage the code can simply be typed again.
  }
}

export async function recalledInvite(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export async function previewInvitation(token: string): Promise<(Home & { tenant_name: string }) | null> {
  const { data, error } = await requireSupabase().rpc('tenant_invitation_preview', { p_token: token });
  check(error);
  return ((data ?? []) as Array<Home & { tenant_name: string }>)[0] ?? null;
}

export async function acceptInvitation(token: string): Promise<void> {
  const { data, error } = await requireSupabase().rpc('accept_tenant_invitation', { p_token: token });
  check(error);
  if (data !== true) throw new Error('This code no longer works. Ask your landlord for a new one.');
}

export async function myTenancies(): Promise<Tenancy[]> {
  const { data, error } = await requireSupabase().rpc('my_tenancies');
  check(error);
  return (data ?? []) as Tenancy[];
}

export async function myReports(): Promise<MyReport[]> {
  const { data, error } = await requireSupabase().rpc('my_reports');
  check(error);
  return (data ?? []) as MyReport[];
}

/** A photo or clip chosen on the phone, held until the report is sent. */
export interface ReportFile {
  uri: string;
  fileName: string;
  mimeType: string | null;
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
export async function reportProblem(input: NewReport, files: ReportFile[]): Promise<{ failed: number }> {
  const supabase = requireSupabase();
  const { data, error } = await supabase.rpc('report_problem', {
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
    try {
      const ending = /\.([a-z0-9]{2,5})$/iu.exec(file.fileName)?.[1]?.toLowerCase() ?? 'jpg';
      // React Native has no File, so the bytes are read from the local file and sent as is.
      const bytes = await (await fetch(file.uri)).arrayBuffer();
      const upload = await supabase.storage
        .from('tenant-files')
        .upload(`${data as string}/${Date.now()}-${index}.${ending}`, bytes, { contentType: file.mimeType ?? undefined });
      if (upload.error) failed += 1;
    } catch {
      failed += 1;
    }
  }
  return { failed };
}

export async function reportFiles(reportId: string): Promise<Array<{ url: string; video: boolean }>> {
  const bucket = requireSupabase().storage.from('tenant-files');
  const { data, error } = await bucket.list(reportId, { limit: 10 });
  check(error);
  const paths = (data ?? []).map(file => `${reportId}/${file.name}`);
  if (paths.length === 0) return [];
  const links = await bucket.createSignedUrls(paths, 3600);
  check(links.error);
  const found: Array<{ url: string; video: boolean }> = [];
  for (const row of links.data ?? []) {
    if (row.signedUrl) found.push({ url: row.signedUrl, video: /\.(mp4|mov)$/iu.test(row.path ?? '') });
  }
  return found;
}

export async function reportMessages(reportId: string): Promise<ReportMessage[]> {
  const { data, error } = await requireSupabase()
    .from('tenant_report_messages')
    .select('id,from_tenant,body,created_at')
    .eq('report_id', reportId)
    .order('created_at');
  check(error);
  return (data ?? []) as ReportMessage[];
}

export async function sendReportMessage(reportId: string, body: string): Promise<void> {
  check((await requireSupabase().rpc('send_report_message', { p_report: reportId, p_body: body })).error);
}

export async function withdrawReport(reportId: string): Promise<void> {
  check((await requireSupabase().rpc('withdraw_report', { p_report: reportId })).error);
}

export async function confirmReport(reportId: string, fixed: boolean): Promise<void> {
  check((await requireSupabase().rpc('confirm_report', { p_report: reportId, p_fixed: fixed })).error);
}
