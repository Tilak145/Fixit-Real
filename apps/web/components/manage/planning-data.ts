// Repeating maintenance and saved pros. The database checks who is asking.
import { requireSupabase } from "@/lib/supabase";
import { readableError } from "@/lib/manage-model";

function check(error: { message: string } | null) {
  if (error) throw new Error(readableError(error.message));
}

export interface Repeat {
  id: string;
  property_id: string;
  unit_id: string | null;
  category_slug: string;
  title: string;
  description: string;
  every_months: number;
  next_due: string;
  active: boolean;
}

export type NewRepeat = Omit<Repeat, "id" | "active">;

/** Makes any repair that has fallen due, then lists the schedules. */
export async function listRepeats(organizationId: string): Promise<Repeat[]> {
  const supabase = requireSupabase();
  check((await supabase.rpc("make_my_due_repairs", { p_org: organizationId })).error);
  const { data, error } = await supabase
    .from("recurring_maintenance")
    .select("id,property_id,unit_id,category_slug,title,description,every_months,next_due,active")
    .eq("organization_id", organizationId)
    .order("next_due");
  check(error);
  return (data ?? []) as Repeat[];
}

export async function addRepeat(organizationId: string, repeat: NewRepeat): Promise<void> {
  const supabase = requireSupabase();
  check((await supabase.from("recurring_maintenance").insert({ ...repeat, organization_id: organizationId })).error);
  // One that is already close shows on the calendar straight away.
  check((await supabase.rpc("make_my_due_repairs", { p_org: organizationId })).error);
}

export async function removeRepeat(id: string): Promise<void> {
  check((await requireSupabase().from("recurring_maintenance").delete().eq("id", id)).error);
}

export interface OrgPro {
  provider_id: string;
  business_name: string;
  listed: boolean;
  prices: number;
  jobs: number;
  completed: number;
  spent_cents: number;
  last_at: string | null;
  saved: boolean;
}

export async function listOrgPros(organizationId: string): Promise<OrgPro[]> {
  const { data, error } = await requireSupabase().rpc("my_org_pros", { p_org: organizationId });
  check(error);
  return (data ?? []) as OrgPro[];
}

export async function setProSaved(organizationId: string, providerId: string, saved: boolean): Promise<void> {
  const supabase = requireSupabase();
  const { error } = saved
    ? await supabase.rpc("save_pro", { p_org: organizationId, p_provider: providerId })
    : await supabase.from("favorite_pros").delete().eq("organization_id", organizationId).eq("provider_id", providerId);
  check(error);
}
