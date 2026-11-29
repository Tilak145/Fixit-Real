// Tenant invitations and tenancies. Every change goes through a database
// function that checks who is asking.
import { requireSupabase } from "@/lib/supabase";
import { readableError } from "@/lib/manage-model";

function check(error: { message: string } | null) {
  if (error) throw new Error(readableError(error.message));
}

export interface Invitation {
  id: string;
  property_id: string;
  unit_id: string | null;
  tenant_name: string;
  expires_at: string;
}

export interface Tenancy {
  id: string;
  property_id: string;
  unit_id: string | null;
  tenant_name: string;
  started_at: string;
}

export interface Home {
  landlord_name: string;
  property_name: string;
  address: string;
  city: string;
  unit_label: string | null;
}

/** Links still waiting to be used. */
export async function listInvitations(organizationId: string): Promise<Invitation[]> {
  const { data, error } = await requireSupabase()
    .from("tenant_invitations")
    .select("id,property_id,unit_id,tenant_name,expires_at")
    .eq("organization_id", organizationId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("expires_at", { ascending: false });
  check(error);
  return (data ?? []) as Invitation[];
}

export async function listTenancies(organizationId: string): Promise<Tenancy[]> {
  const { data, error } = await requireSupabase()
    .from("tenant_memberships")
    .select("id,property_id,unit_id,tenant_name,started_at")
    .eq("organization_id", organizationId)
    .is("ended_at", null)
    .order("tenant_name");
  check(error);
  return (data ?? []) as Tenancy[];
}

/** The private link to send. It can only be read now: the database keeps no copy. */
export async function createInvitation(propertyId: string, unitId: string | null, name: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc("create_tenant_invitation", {
    p_property: propertyId,
    p_unit: unitId,
    p_name: name.trim(),
  });
  check(error);
  // After the # so the secret is not sent to the web server or its logs.
  return `${window.location.origin}/tenant#invite=${data as string}`;
}

export async function cancelInvitation(id: string): Promise<void> {
  check((await requireSupabase().rpc("cancel_tenant_invitation", { p_id: id })).error);
}

export async function endTenancy(id: string): Promise<void> {
  check((await requireSupabase().rpc("end_tenancy", { p_id: id })).error);
}

export async function previewInvitation(token: string): Promise<(Home & { tenant_name: string }) | null> {
  const { data, error } = await requireSupabase().rpc("tenant_invitation_preview", { p_token: token });
  check(error);
  return ((data ?? []) as Array<Home & { tenant_name: string }>)[0] ?? null;
}

export async function acceptInvitation(token: string): Promise<void> {
  check((await requireSupabase().rpc("accept_tenant_invitation", { p_token: token })).error);
}

export async function myTenancies(): Promise<Array<Home & { id: string }>> {
  const { data, error } = await requireSupabase().rpc("my_tenancies");
  check(error);
  return (data ?? []) as Array<Home & { id: string }>;
}
