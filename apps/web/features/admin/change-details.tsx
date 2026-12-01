"use client";

// Change a customer's or pro's name, phone and email, with the code we email to
// them. The change-details function checks everything; this is only the form.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MailCheck, Search, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { requireSupabase } from "@/lib/supabase";

/** What is shown before the code is checked. */
type Target = { kind: "customer" | "pro"; name: string; email_hint: string | null; has_login: boolean };
/** What is shown after it. */
type Details = { name: string; contact_name: string | null; phone: string; email: string };
type Form = { name: string; contactName: string; phone: string; email: string };

async function ask<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke("change-details", { body });
  if (error) throw new Error("Could not reach the server. Try again.");
  if (data?.error) throw new Error(data.error as string);
  return data as T;
}

const label = "block text-[12.5px] font-bold text-foreground/70";

function Problem({ error }: { error: unknown }) {
  return error ? <p role="alert" className="text-[13.5px] text-destructive">{(error as Error).message}</p> : null;
}

export function AdminChangeDetails({ isOwner }: { isOwner: boolean }) {
  const [draft, setDraft] = useState("");
  const [found, setFound] = useState<{ number: string; target: Target } | null>(null);
  const [saved, setSaved] = useState(false);
  const find = useMutation({
    mutationFn: async (number: string) => ({ number, target: (await ask<{ target: Target }>({ action: "find", number })).target }),
    onSuccess: setFound,
  });

  return (
    <div className="grid max-w-3xl gap-5">
      <Card>
        <CardContent className="p-5">
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              setFound(null);
              setSaved(false);
              find.mutate(draft);
            }}
          >
            <label className="block w-full max-w-[260px]">
              <span className={label}>FixIt number</span>
              <Input value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 9))} inputMode="numeric" className="mt-1 h-11 font-display text-lg tabular-nums tracking-[0.12em]" />
            </label>
            <Button type="submit" disabled={(draft.length !== 6 && draft.length !== 9) || find.isPending}>
              <Search className="h-4 w-4" aria-hidden="true" /> {find.isPending ? "Looking up…" : "Find"}
            </Button>
          </form>
          <p className="mt-3 text-[12.5px] text-muted-foreground">Six digits for a customer, nine for a pro.</p>
          <div className="mt-2"><Problem error={find.error} /></div>
        </CardContent>
      </Card>

      {saved ? (
        <p role="status" className="rounded-xl border border-border bg-card p-4 text-[14px] font-semibold">
          Saved. The person has been emailed that their details changed.
        </p>
      ) : null}

      {found ? (
        <Editor
          key={found.number}
          number={found.number}
          target={found.target}
          isOwner={isOwner}
          onSaved={() => {
            setFound(null);
            setSaved(true);
          }}
        />
      ) : null}

      {isOwner ? <History /> : null}
    </div>
  );
}

function Editor({ number, target, isOwner, onSaved }: { number: string; target: Target; isOwner: boolean; onSaved: () => void }) {
  const [sent, setSent] = useState<{ codeId: string; sentTo: string } | null>(null);
  const [code, setCode] = useState("");
  const [override, setOverride] = useState(false);
  const [reason, setReason] = useState("");
  // Nothing to change is on screen until the code, or the owner's reason, opens it.
  const [opened, setOpened] = useState<{ details: Details; proof: Record<string, unknown> } | null>(null);

  const send = useMutation({
    mutationFn: () => ask<{ codeId: string; sentTo: string }>({ action: "send_code", number }),
    onSuccess: (result) => {
      setSent(result);
      setCode("");
      verify.reset();
    },
  });
  const verify = useMutation({
    mutationFn: async () => {
      const proof: Record<string, unknown> = override ? { action: "override", reason } : { action: "apply", codeId: sent?.codeId };
      const { details } = await ask<{ details: Details }>(
        override ? { action: "override_open", number, reason } : { action: "verify", number, codeId: sent?.codeId, code },
      );
      return { details, proof };
    },
    onSuccess: setOpened,
  });
  const ready = override ? reason.trim().length >= 20 : !!sent && code.length === 6;

  return (
    <Card>
      <CardContent className="grid gap-4 p-5">
        <div>
          <p className="text-[12.5px] font-bold uppercase tracking-wide text-primary">
            {target.kind === "customer" ? "Customer" : "Pro"} {number}
          </p>
          <h2 className="font-display text-2xl font-semibold">{target.name || "No name yet"}</h2>
        </div>

        {opened ? (
          <>
            <p role="status" className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 p-3 text-[13.5px] font-semibold">
              <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
              {opened.proof.action === "apply" ? "Verified with their code. You have 15 minutes to make one change." : "Opened without a code. Your reason will be kept on record."}
            </p>
            <ChangeForm number={number} kind={target.kind} details={opened.details} proof={opened.proof} onSaved={onSaved} />
          </>
        ) : (
          <div className="rounded-xl border border-border bg-muted/30 p-4">
            <p className="mb-2 flex items-center gap-2 text-[14px] font-semibold">
              <MailCheck className="h-4 w-4 text-primary" aria-hidden="true" /> Verify it is really them
            </p>
            <p className="mb-3 text-[13px] text-muted-foreground">
              The code goes to {target.email_hint ?? "the email on their account"}, the one already on their account
              {target.has_login ? "" : " (they have no sign-in yet, so the business email)"}. Their details open only after the code is checked.
            </p>
            <Button type="button" variant="outline" disabled={send.isPending || override} onClick={() => send.mutate()}>
              {send.isPending ? "Sending…" : sent ? "Send a new code" : "Email the code"}
            </Button>
            {sent && !override ? (
              <label className={`${label} mt-3 max-w-[220px]`}>
                Code they read to you (sent to {sent.sentTo})
                <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="off" className="mt-1 h-11 font-display text-lg tabular-nums tracking-[0.2em]" />
              </label>
            ) : null}
            <div className="mt-2"><Problem error={send.error} /></div>
            {isOwner ? (
              <div className="mt-3 border-t border-border pt-3">
                <label className="flex items-center gap-2 text-[13px] font-semibold">
                  <input type="checkbox" checked={override} onChange={(e) => { setOverride(e.target.checked); verify.reset(); }} />
                  They cannot open that email (owner only)
                </label>
                {override ? (
                  <label className={`${label} mt-2`}>
                    Why, and how you checked who they are (kept on record)
                    <textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={3} className="mt-1 w-full rounded-md border border-input bg-background p-2 text-[14px] font-normal" />
                  </label>
                ) : null}
              </div>
            ) : null}
            <div className="mt-3"><Problem error={verify.error} /></div>
            <Button type="button" className="mt-1" disabled={!ready || verify.isPending} onClick={() => verify.mutate()}>
              <ShieldCheck className="h-4 w-4" aria-hidden="true" /> {verify.isPending ? "Checking…" : override ? "Open without a code" : "Verify code"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ChangeForm({ number, kind, details, proof, onSaved }: { number: string; kind: Target["kind"]; details: Details; proof: Record<string, unknown>; onSaved: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Form>({ name: details.name, contactName: details.contact_name ?? "", phone: details.phone, email: details.email });
  const save = useMutation({
    mutationFn: () => ask<{ saved: true }>({ ...proof, number, ...form }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["admin-detail-changes"] });
      onSaved();
    },
  });
  const changed =
    form.name !== details.name || form.contactName !== (details.contact_name ?? "") || form.phone !== details.phone || form.email !== details.email;
  const field = (key: keyof Form, title: string, type = "text") => (
    <label className={label}>
      {title}
      <Input type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 h-11 font-normal" />
    </label>
  );

  return (
    <form
      className="grid gap-3 sm:grid-cols-2"
      onSubmit={(event) => {
        event.preventDefault();
        save.mutate();
      }}
    >
      <p className="text-[14px] font-semibold sm:col-span-2">Make the change</p>
      {field("name", kind === "pro" ? "Business name" : "Name")}
      {kind === "pro" ? field("contactName", "Contact name") : null}
      {field("phone", "Phone", "tel")}
      {field("email", "Email", "email")}
      <div className="sm:col-span-2"><Problem error={save.error} /></div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={!changed || save.isPending}>
          <ShieldCheck className="h-4 w-4" aria-hidden="true" /> {save.isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
type Change = { id: string; target_number: string; changed_by_email: string | null; method: string; reason: string | null; created_at: string };

function History() {
  const history = useQuery({
    queryKey: ["admin-detail-changes"],
    queryFn: async () => {
      const { data, error } = await requireSupabase()
        .from("detail_changes")
        .select("id,target_number,changed_by_email,method,reason,created_at")
        .order("created_at", { ascending: false })
        .limit(30);
      if (error) throw new Error(error.message);
      return (data ?? []) as Change[];
    },
  });
  return (
    <Card>
      <CardContent className="p-5">
        <h2 className="mb-3 font-display text-lg font-semibold">Recent changes</h2>
        <Problem error={history.error} />
        {history.data?.length === 0 ? <p className="text-[13px] text-muted-foreground">No changes yet.</p> : null}
        <ul className="grid gap-2 text-[13.5px]">
          {history.data?.map((change) => (
            <li key={change.id} className="rounded-lg border border-border p-3">
              <strong>{change.target_number}</strong> · by {change.changed_by_email ?? "a team member"} ·{" "}
              {new Date(change.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              <span className="block text-muted-foreground">{change.method === "code" ? "With the emailed code" : `Without a code: ${change.reason}`}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
