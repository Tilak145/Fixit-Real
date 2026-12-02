// Invoices and expenses. The database lets only this account's managers in.
import { requireSupabase } from "@/lib/supabase";
import { readableError } from "@/lib/manage-model";
import type { MoneyRecord } from "@/lib/money-model";

function check(error: { message: string } | null) {
  if (error) throw new Error(readableError(error.message));
}

const FIELDS = "id,property_id,unit_id,maintenance_request_id,kind,vendor,description,invoice_number,amount_cents,spent_on,paid,paid_on,file_path";

export async function listRecords(organizationId: string): Promise<MoneyRecord[]> {
  const { data, error } = await requireSupabase()
    .from("expense_records")
    .select(FIELDS)
    .eq("organization_id", organizationId)
    .order("spent_on", { ascending: false })
    .limit(2000);
  check(error);
  return (data ?? []) as MoneyRecord[];
}

export type NewRecord = Omit<MoneyRecord, "id" | "file_path" | "paid_on">;

export async function addRecord(organizationId: string, record: NewRecord, file: File | null): Promise<void> {
  const supabase = requireSupabase();
  let path: string | null = null;
  if (file) {
    const ending = /\.([a-z0-9]{2,5})$/iu.exec(file.name)?.[1]?.toLowerCase() ?? "pdf";
    path = `${organizationId}/money/${Date.now()}.${ending}`;
    check((await supabase.storage.from("property-files").upload(path, file, { contentType: file.type })).error);
  }
  const { error } = await supabase.from("expense_records").insert({
    ...record,
    organization_id: organizationId,
    file_path: path,
    paid_on: record.paid ? record.spent_on : null,
  });
  if (error && path) await supabase.storage.from("property-files").remove([path]);
  if (error?.code === "23505") throw new Error("That repair is already recorded.");
  check(error);
}

export async function setPaid(id: string, paid: boolean): Promise<void> {
  const today = new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  check((await requireSupabase().from("expense_records").update({ paid, paid_on: paid ? day : null }).eq("id", id)).error);
}

export async function removeRecord(record: MoneyRecord): Promise<void> {
  const supabase = requireSupabase();
  check((await supabase.from("expense_records").delete().eq("id", record.id)).error);
  if (record.file_path) await supabase.storage.from("property-files").remove([record.file_path]);
}

export async function fileLink(path: string): Promise<string> {
  const { data, error } = await requireSupabase().storage.from("property-files").createSignedUrl(path, 300);
  check(error);
  return data!.signedUrl;
}
