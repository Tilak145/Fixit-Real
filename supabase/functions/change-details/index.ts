// Changes a customer's or pro's name, phone and email, only with the code sent
// to that person. The code is made, mailed and checked here: it never reaches a
// browser, and staff learn it only if the person reads it out.
//
// Deploy with deploy_edge_function. Requires the verified_detail_changes migration.

import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const RESEND_URL = "https://api.resend.com/emails";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Problems are answered with 200 and an `error` the screen can show as written.
function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "content-type": "application/json" } });
}

interface Target {
  kind: "customer" | "pro";
  user_id: string | null;
  provider_id: string | null;
  name: string;
  contact_name: string | null;
  phone: string;
  email: string;
  login_email: string | null;
}

interface Details { name: string; contactName: string; phone: string; email: string }

interface MailConfig { apiKey: string; from: string; replyTo: string | null }

// deno-lint-ignore no-explicit-any
async function readMailConfig(admin: any): Promise<MailConfig | null> {
  const envKey = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  const envFrom = (Deno.env.get("MAIL_FROM") ?? "").trim();
  if (envKey && envFrom) return { apiKey: envKey, from: envFrom, replyTo: Deno.env.get("MAIL_REPLY_TO") ?? null };
  const { data, error } = await admin.from("mail_settings").select("api_key, from_address, reply_to").limit(1).maybeSingle();
  if (error || !data) return null;
  const row = data as { api_key: string | null; from_address: string | null; reply_to: string | null };
  if (!row.api_key || !row.from_address) return null;
  return { apiKey: row.api_key, from: row.from_address, replyTo: row.reply_to };
}

async function sendMail(mail: MailConfig, to: string, subject: string, text: string): Promise<boolean> {
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { authorization: `Bearer ${mail.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ from: mail.from, to: [to], subject, text, ...(mail.replyTo ? { reply_to: mail.replyTo } : {}) }),
      signal: AbortSignal.timeout(15000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function sixDigits(): string {
  const value = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  return String(value).padStart(6, "0");
}

/** "jo***@mail.com", so staff can say where it went without being told more. */
function masked(email: string): string {
  const [name, domain] = email.split("@");
  return `${name.slice(0, 2)}***@${domain ?? ""}`;
}

function clean(input: Record<string, unknown>): Details | string {
  const text = (key: string) => String(input[key] ?? "").trim();
  const details = { name: text("name"), contactName: text("contactName"), phone: text("phone"), email: text("email").toLowerCase() };
  if (details.name.length < 2 || details.name.length > 120) return "Enter a name between 2 and 120 characters.";
  if (details.contactName.length > 120) return "The contact name is too long.";
  const digits = details.phone.replace(/\D/gu, "");
  if (details.phone && (digits.length < 10 || details.phone.length > 40)) return "Enter a phone number with at least 10 digits.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(details.email) || details.email.length > 254) return "Enter a valid email address.";
  return details;
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (!url || !serviceKey || !anonKey) return json({ error: "Not configured." }, 500);

  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) return json({ error: "Sign in first." }, 401);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: caller, error: callerError } = await admin.auth.getUser(token);
  if (callerError || !caller.user) return json({ error: "Sign in first." }, 401);

  // The database decides who may, with the caller's own sign-in.
  const asCaller = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const [allowed, owner] = await Promise.all([asCaller.rpc("can_open", { p_screen: "change_details" }), asCaller.rpc("is_owner")]);
  if (allowed.data !== true) return json({ error: "You have not been given access to change details." }, 403);
  const isOwner = owner.data === true;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  const action = String(body.action ?? "");
  const number = String(body.number ?? "").replace(/\D/gu, "");
  const { data: found, error: findError } = await admin.rpc("detail_target", { p_number: number });
  if (findError) return json({ error: "Could not look that up." });
  const target = found as Target | null;
  if (!target) return json({ error: "No customer or pro has that number." });

  // Staff may not change another member of staff, or themselves, through here.
  if (target.user_id && !isOwner) {
    const { data: staff } = await admin.from("app_roles").select("role").eq("user_id", target.user_id).maybeSingle();
    if (staff) return json({ error: "That is a FixIt team account. Only the owner can change it." });
  }

  // Before the code is checked, staff see only who it is, to be sure of the account.
  if (action === "find") {
    const to = target.login_email || target.email;
    return json({ target: { kind: target.kind, name: target.name, email_hint: to ? masked(to) : null, has_login: !!target.login_email } });
  }
  const details_shown = { name: target.name, contact_name: target.contact_name, phone: target.phone, email: target.email };

  const mail = await readMailConfig(admin);
  const codeTo = target.login_email || target.email;

  if (action === "send_code") {
    if (!codeTo) return json({ error: "This account has no email to send a code to. The owner must change it." });
    if (!mail) return json({ error: "Email is not set up here, so no code can be sent." });
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const [forTarget, byStaff] = await Promise.all([
      admin.from("detail_change_codes").select("id", { count: "exact", head: true }).eq("target_number", number).gt("created_at", hourAgo),
      admin.from("detail_change_codes").select("id", { count: "exact", head: true }).eq("staff_id", caller.user.id).gt("created_at", hourAgo),
    ]);
    if ((forTarget.count ?? 0) >= 3) return json({ error: "Three codes were already sent for this account in the last hour. Wait before sending another." });
    if ((byStaff.count ?? 0) >= 20) return json({ error: "You have sent too many codes in the last hour." });

    const id = crypto.randomUUID();
    const code = sixDigits();
    const { error } = await admin.from("detail_change_codes").insert({ id, target_number: number, staff_id: caller.user.id, code_hash: await sha256(`${id}:${code}`) });
    if (error) return json({ error: "Could not create a code." });
    const sent = await sendMail(
      mail,
      codeTo,
      "Your FixIt code",
      `Your FixIt code is ${code}\n\nA FixIt team member is about to change the details on your account. Read them this code only if you asked for the change. It works for 15 minutes.\n\nIf you did not ask, do not share it and reply to this email.`,
    );
    if (!sent) return json({ error: "The email could not be sent. Try again shortly." });
    return json({ codeId: id, sentTo: masked(codeTo) });
  }

  const codeId = String(body.codeId ?? "");
  const validId = /^[0-9a-f-]{36}$/iu.test(codeId);

  // The right code opens the details.
  if (action === "verify") {
    const code = String(body.code ?? "").replace(/\D/gu, "");
    if (!validId || code.length !== 6) return json({ error: "Enter the six-digit code." });
    const { data: result, error } = await admin.rpc("use_detail_code", { p_id: codeId, p_staff: caller.user.id, p_number: number, p_hash: await sha256(`${codeId}:${code}`) });
    if (error) return json({ error: "Could not check the code." });
    if (result === "wrong") return json({ error: "That code is not right. Ask them to read it again." });
    if (result === "locked") return json({ error: "Too many wrong tries. Send a new code." });
    if (result !== "ok") return json({ error: "That code has expired. Send a new one." });
    return json({ details: details_shown });
  }
  // The owner's way in when the person has lost their email.
  if (action === "override_open") {
    if (!isOwner) return json({ error: "Only the owner can change details without a code." }, 403);
    if (String(body.reason ?? "").trim().length < 20) return json({ error: "Write why, and how you checked who they are (at least 20 characters)." });
    return json({ details: details_shown });
  }

  if (action !== "apply" && action !== "override") return json({ error: "Unknown action." }, 400);
  const details = clean(body);
  if (typeof details === "string") return json({ error: details });

  const reason = String(body.reason ?? "").trim();
  if (action === "override") {
    if (!isOwner) return json({ error: "Only the owner can change details without a code." }, 403);
    if (reason.length < 20 || reason.length > 500) return json({ error: "Write why, and how you checked who they are (at least 20 characters)." });
  }

  // The sign-in email moves first: it is the step that can be refused.
  const emailChanged = details.email !== target.email.toLowerCase();
  if (emailChanged && target.user_id) {
    const { data: existing } = await admin.rpc("email_in_use", { p_email: details.email, p_except: target.user_id });
    if (existing === true) return json({ error: "Another account already uses that email." });
  }

  if (action === "apply") {
    if (!validId) return json({ error: "Send the person a code first." });
    const { data: spent, error } = await admin.rpc("spend_detail_code", { p_id: codeId, p_staff: caller.user.id, p_number: number });
    if (error) return json({ error: "Could not check the code." });
    if (spent !== true) return json({ error: "The code was not checked or has run out. Send a new one." });
  }

  if (emailChanged && target.user_id) {
    const { error } = await admin.auth.admin.updateUserById(target.user_id, { email: details.email, email_confirm: true });
    if (error) return json({ error: "The sign-in email could not be changed. Nothing was changed." });
  }
  const { error: applyError } = await admin.rpc("apply_detail_change", {
    p_number: number,
    p_name: details.name,
    p_contact_name: details.contactName,
    p_phone: details.phone,
    p_email: details.email,
  });
  if (applyError) {
    if (emailChanged && target.user_id) await admin.auth.admin.updateUserById(target.user_id, { email: target.email, email_confirm: true });
    return json({ error: "The change could not be saved." });
  }

  const before = { name: target.name, contact_name: target.contact_name, phone: target.phone, email: target.email };
  const after = { name: details.name, contact_name: target.kind === "pro" ? details.contactName : null, phone: details.phone, email: details.email };
  await admin.from("detail_changes").insert({
    target_number: number,
    kind: target.kind,
    changed_by: caller.user.id,
    changed_by_email: caller.user.email ?? null,
    method: action === "apply" ? "code" : "owner_override",
    reason: action === "override" ? reason : null,
    before,
    after,
  });

  // Tell the person, at the old address as well as a new one.
  if (mail) {
    const notice = "The details on your FixIt account (name, phone or email) were just changed by FixIt at your request.\n\nIf you did not ask for this, reply to this email straight away.";
    const addresses = [...new Set([codeTo, details.email].filter(Boolean))] as string[];
    await Promise.all(addresses.map((to) => sendMail(mail, to, "Your FixIt details were changed", notice)));
  }

  return json({ saved: true });
});
