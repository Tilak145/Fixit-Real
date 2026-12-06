// Emails FixIt admins when something needs them, such as a new professional
// waiting for review. Woken by the database as soon as an alert is saved, and
// once a minute for retries.
//
// It needs no secret to be called: it only sends alerts already in the queue,
// each one is claimed by a single call, and an extra call finds nothing to do.

import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const APP_URL = (Deno.env.get("APP_URL") ?? "").replace(/\/+$/u, "") || "https://www.fixitls.com";
const MAX_ATTEMPTS = 5;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

interface Claimed { id: string; title: string; body: string; email: string | null; email_attempts: number }

Deno.serve(async () => {
  if (!url || !serviceKey) return json({ error: "Not configured." }, 500);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  let apiKey = (Deno.env.get("RESEND_API_KEY") ?? "").trim();
  let from = (Deno.env.get("MAIL_FROM") ?? "").trim();
  if (!apiKey || !from) {
    const { data } = await admin.from("mail_settings").select("api_key, from_address").limit(1).maybeSingle();
    apiKey = data?.api_key ?? "";
    from = data?.from_address ?? "";
  }
  if (!apiKey || !from) return json({ error: "No email provider is connected." }, 200);

  const { data: claimed, error } = await admin.rpc("claim_admin_emails", { p_limit: 25 });
  if (error) return json({ error: error.message }, 500);
  const notices = (claimed ?? []) as Claimed[];

  let sent = 0;
  for (const notice of notices) {
    const mark = (email_status: string, email_detail: string | null) =>
      admin.from("admin_notices").update({ email_status, email_detail }).eq("id", notice.id);
    const to = notice.email?.trim();
    if (!to) {
      await mark("failed", "No email address.");
      continue;
    }
    const link = `${APP_URL}/admin`;
    const html = `<!doctype html><html><body style="font:16px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1b2430;background:#f6f8fb;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:14px;padding:28px;border:1px solid #e5e9f0">
    <div style="font-weight:800;font-size:20px;color:#0d2c54;margin-bottom:16px">FixIt <span style="font-weight:500;font-size:13px;color:#6b7785">ADMIN</span></div>
    <p style="margin:0 0 8px;font-size:19px;font-weight:800;color:#0b2545">${esc(notice.title)}</p>
    <p style="margin:0">${esc(notice.body)}</p>
    <p style="margin:22px 0 0"><a href="${link}" style="display:inline-block;background:#f7941d;color:#fff;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Open admin</a></p>
  </div></body></html>`;
    let problem = "";
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "idempotency-key": `admin-${notice.id}`,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: notice.title,
          text: `${notice.title}\n\n${notice.body}\n\nOpen admin: ${link}`,
          html,
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) problem = `The email provider answered ${response.status}.`;
    } catch {
      problem = "Could not reach the email provider.";
    }
    if (!problem) {
      await mark("sent", null);
      sent += 1;
    } else {
      await mark(notice.email_attempts >= MAX_ATTEMPTS ? "failed" : "pending", problem);
    }
  }
  return json({ claimed: notices.length, sent });
});
