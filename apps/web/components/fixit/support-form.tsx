"use client";

import { useState } from "react";
import { Check, Send } from "lucide-react";

import { useAuth } from "@/lib/auth-context";
import { requireSupabase } from "@/lib/supabase";
import { SITE_EMAIL } from "@/lib/site-contact";

export type SupportTopic = "review" | "account" | "billing" | "other";

const TOPICS: Array<{ value: SupportTopic; label: string }> = [
  { value: "review", label: "My business is in review" },
  { value: "account", label: "My account or details" },
  { value: "billing", label: "Plans or payments" },
  { value: "other", label: "Something else" },
];

const field = "w-full rounded-md border border-input bg-input px-3 text-sm outline-none ring-ring focus:ring-2";

/**
 * Write to FixIt without leaving the page. A signed-in person fills in a short
 * form and it lands in the dashboard's Support messages; the reply comes by
 * email. The email address is shown as well for anyone who would rather write
 * from their own mail.
 */
export function SupportForm({ defaultTopic = "other", defaultName = "", onClose }: { defaultTopic?: SupportTopic; defaultName?: string; onClose?: () => void }) {
  const { user } = useAuth();
  const [topic, setTopic] = useState<SupportTopic>(defaultTopic);
  const [name, setName] = useState(defaultName);
  const [email, setEmail] = useState(user?.email ?? "");
  const [message, setMessage] = useState("");
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const ready = message.trim().length >= 10 && email.includes("@");

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    setPhase("sending");
    setError(null);
    const { error: failure } = await requireSupabase()
      .from("support_messages")
      .insert({ topic, name: name.trim() || null, email: email.trim(), message: message.trim() });
    if (failure) {
      setPhase("idle");
      setError(failure.message.includes("several messages") ? failure.message : "That could not be sent. Please try again, or email us instead.");
      return;
    }
    setPhase("sent");
  };

  if (phase === "sent") {
    return (
      <div role="status" className="rounded-xl border border-[#CBE7D3] bg-[#F3FBF5] p-4 text-left">
        <p className="flex items-center gap-2 font-semibold text-[#1B7F3B]">
          <Check className="h-4 w-4" aria-hidden="true" /> Message sent
        </p>
        <p className="mt-1 text-[13.5px] text-foreground/80">We will reply to {email.trim()}. You do not need to send it again.</p>
        <p className="mt-2 text-[13px] text-muted-foreground">
          You can also email <a className="font-bold text-primary hover:underline" href={`mailto:${SITE_EMAIL}`}>{SITE_EMAIL}</a>.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void send(event)} className="grid gap-3 text-left">
      <label className="block">
        <span className="mb-1 block text-xs font-bold text-foreground/70">What is it about?</span>
        <select value={topic} onChange={(event) => setTopic(event.target.value as SupportTopic)} className={`${field} h-[42px]`}>
          {TOPICS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </select>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-foreground/70">Your name (optional)</span>
          <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} className={`${field} h-[42px]`} />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-bold text-foreground/70">Email for our reply</span>
          <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} className={`${field} h-[42px]`} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-bold text-foreground/70">
          Your message <span className="font-normal text-muted-foreground">{message.length}/4000</span>
        </span>
        <textarea required rows={5} maxLength={4000} value={message} onChange={(event) => setMessage(event.target.value)} className={`${field} py-2.5`} placeholder="Tell us what you need. Include anything we should know." />
      </label>
      {error ? <p role="alert" className="text-[13px] text-destructive">{error}</p> : null}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={!ready || phase === "sending"} className="inline-flex h-11 items-center gap-2 rounded-md bg-accent px-5 text-sm font-bold text-accent-foreground hover:bg-accent/90 disabled:opacity-60">
          <Send className="h-4 w-4" aria-hidden="true" /> {phase === "sending" ? "Sending…" : "Send message"}
        </button>
        {onClose ? (
          <button type="button" onClick={onClose} className="text-sm font-bold text-foreground/70 hover:underline">Cancel</button>
        ) : null}
      </div>
      <p className="text-[12.5px] text-muted-foreground">
        Prefer email? Write to <a className="font-bold text-primary hover:underline" href={`mailto:${SITE_EMAIL}`}>{SITE_EMAIL}</a>.
      </p>
    </form>
  );
}