"use client";

import { useState } from "react";
import { BellRing, Check } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useStates } from "@/components/fixit/city-select";
import { CORE_CATEGORIES } from "@/components/fixit/service-icons";
import { US_STATES } from "@/lib/city-label";
import { cleanZip, statusLabel } from "@/lib/markets";
import { getSupabase } from "@/lib/supabase";

type Kind = "customer" | "contractor";

const input = "h-[42px] w-full rounded-md border border-input bg-input px-3 text-sm outline-none ring-ring focus:ring-2";

/**
 * "Not in your area yet?" A customer or a contractor tells us where they are and
 * is added to that place's waiting list. It only accepts places that are not open:
 * for an open place the database refuses, and the form points them to the normal
 * request or sign-up instead.
 */
export function MarketWaitlist({ initialKind, initialState, initialCity }: { initialKind: Kind; initialState: string; initialCity: string }) {
  const { states } = useStates();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [state, setState] = useState(US_STATES.some(([code]) => code === initialState) ? initialState : "");
  const [city, setCity] = useState(initialCity);
  const [zip, setZip] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [business, setBusiness] = useState("");
  const [trade, setTrade] = useState("");
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<"idle" | "saving" | "done" | "open">("idle");
  const [error, setError] = useState<string | null>(null);

  const status = states.find((item) => item.code === state)?.status ?? "inactive";
  const zipBad = zip.trim() !== "" && !cleanZip(zip);

  const join = async (event: React.FormEvent) => {
    event.preventDefault();
    const supabase = getSupabase();
    if (!supabase) {
      setError("The site cannot save this right now. Please try again later.");
      return;
    }
    if (!state) {
      setError("Choose your state.");
      return;
    }
    setPhase("saving");
    setError(null);
    const { error: insertError } = await supabase.from("market_waitlist").insert({
      kind,
      state,
      city: city.trim() || null,
      zip: cleanZip(zip),
      email: email.trim().toLowerCase(),
      name: name.trim() || null,
      business_name: kind === "contractor" ? business.trim() || null : null,
      trade: trade || null,
      note: note.trim() || null,
    });
    // Already on the list is success. A refusal by the open-market rule is not an error to scold about.
    if (insertError?.code === "23505") return setPhase("done");
    if (insertError?.code === "42501") return setPhase("open");
    if (insertError) {
      setPhase("idle");
      setError(insertError.message.includes("lot of sign-ups") ? insertError.message : "That could not be saved. Check the email address and try again.");
      return;
    }
    setPhase("done");
  };

  if (phase === "done") {
    return (
      <div className="rounded-xl border border-[#CBE7D3] bg-[#F3FBF5] p-6">
        <p className="flex items-center gap-2 font-semibold text-[#1B7F3B]">
          <Check className="h-4 w-4" aria-hidden="true" /> You are on the list
        </p>
        <p className="mt-1 text-[14px] text-foreground/80">
          We will write to {email.trim()} when FixIt opens {city.trim() ? `in ${city.trim()}, ` : "in "}
          {US_STATES.find(([code]) => code === state)?.[1] ?? state}. Nothing has been booked or charged.
        </p>
      </div>
    );
  }
  if (phase === "open") {
    return (
      <div className="rounded-xl border border-border bg-card p-6">
        <p className="font-semibold">FixIt is already open there.</p>
        <p className="mt-1 text-[14px] text-foreground/80">
          {kind === "customer" ? "You can ask for prices now." : "You can sign up as a pro now."}
        </p>
        <a href={kind === "customer" ? "/request" : "/for-businesses"} className="mt-3 inline-flex rounded-md bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground">
          {kind === "customer" ? "Get free quotes" : "Join as a pro"}
        </a>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void join(event)} className="grid gap-4">
      <div>
        <h1 className="font-display text-3xl font-semibold">Not in your area yet?</h1>
        <p className="mt-2 text-[14.5px] text-muted-foreground">
          FixIt is opening city by city. Tell us where you are and we will write the day we open there. It costs nothing.
        </p>
      </div>

      <div role="group" aria-label="I am" className="grid grid-cols-2 gap-2">
        {([["customer", "I need a pro"], ["contractor", "I am a pro"]] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={kind === value}
            onClick={() => setKind(value)}
            className={`rounded-lg border px-4 py-3 text-sm font-bold ${kind === value ? "border-primary bg-[#E9F1FB] text-primary" : "border-border bg-card text-foreground/70"}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">State</span>
          <select required value={state} onChange={(event) => setState(event.target.value)} className={input}>
            <option value="" disabled>Choose your state</option>
            {US_STATES.map(([code, label]) => (
              <option key={code} value={code}>{label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">City</span>
          <input value={city} maxLength={80} onChange={(event) => setCity(event.target.value)} placeholder="For example, Austin" className={input} />
        </label>
      </div>
      {state ? (
        <p className="-mt-2 text-[12.5px] text-muted-foreground">
          {US_STATES.find(([code]) => code === state)?.[1]} is <strong>{statusLabel(status).toLowerCase()}</strong> for FixIt.
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">ZIP code (optional)</span>
          <input value={zip} inputMode="numeric" maxLength={10} onChange={(event) => setZip(event.target.value)} aria-invalid={zipBad} className={input} />
          {zipBad ? <span className="mt-1 block text-[12px] text-destructive">Five digits, for example 44308.</span> : null}
        </label>
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">{kind === "customer" ? "Work you need (optional)" : "Your trade (optional)"}</span>
          <select value={trade} onChange={(event) => setTrade(event.target.value)} className={input}>
            <option value="">Any</option>
            {CORE_CATEGORIES.map((category) => (
              <option key={category.slug} value={category.slug}>{category.name}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="block">
        <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">Your email</span>
        <input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className={input} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">Your name (optional)</span>
          <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} className={input} />
        </label>
        {kind === "contractor" ? (
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">Business name (optional)</span>
            <input value={business} maxLength={150} onChange={(event) => setBusiness(event.target.value)} className={input} />
          </label>
        ) : null}
      </div>
      <label className="block">
        <span className="mb-1 block text-[12.5px] font-bold text-foreground/70">Anything else? (optional)</span>
        <input value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} className={input} />
      </label>

      {error ? <p role="alert" className="text-[13px] text-destructive">{error}</p> : null}
      <Button type="submit" disabled={phase === "saving" || !email.includes("@") || zipBad}>
        <BellRing className="h-4 w-4" aria-hidden="true" /> {phase === "saving" ? "Saving…" : "Put me on the list"}
      </Button>
      <p className="text-[12px] text-muted-foreground">We only use this to tell you when FixIt opens near you. It is not a booking.</p>
    </form>
  );
}