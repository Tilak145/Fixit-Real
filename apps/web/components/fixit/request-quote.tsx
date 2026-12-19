"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { SiteHeader, SiteFooter } from "@/components/fixit/site-chrome";
import { getSupabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth-context";
import { getMyProfile } from "@/lib/fixit";
import { estimateJob, formatEstimateRange, type CostEstimate } from "@/lib/fixit-estimate";
import { AddressInput } from "@/components/fixit/address-input";
import { CitySelect } from "@/components/fixit/city-select";
import { MediaPicker, type PendingMedia } from "@/components/fixit/media-picker";
import { uploadRequestMedia } from "@/lib/fixit";
import { JOB_DRAFT_KEY, readJobDraft } from "@/lib/job-draft";
import { JobQuestionsDialog } from "@/components/fixit/job-questions-dialog";
import { JobSummary } from "@/components/fixit/job-summary";
import {
  cleanAnswers,
  composeDescription,
  hasAnswers,
  questionsFor,
  type JobAnswers,
} from "@/lib/job-questions";
import {
  BUDGET_PRESETS,
  parseDollarsToCents,
  validateBudgetRange,
  type BudgetRange,
} from "@/lib/fixit-budget";
import { useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/messages/en";

const inputClass =
  "h-[44px] w-full rounded-md border border-input bg-input px-3 text-sm outline-none ring-ring focus:ring-2";

// The service a customer picked stays picked: it is remembered on this device
// and refilled on the next request, until they choose a different one.
const SERVICE_KEY = "fixit.request.service";
const SERVICE_SLUGS = [
  "plumbing",
  "electrical",
  "hvac",
  "garage-doors",
  "roofing",
  "appliance-repair",
  "handyman",
  "cleaning",
  "pest-control",
  "landscaping",
];

const SERVICE_NAMES: Record<string, string> = {
  plumbing: "Plumbing",
  electrical: "Electrical",
  hvac: "HVAC",
  "garage-doors": "Garage door",
  roofing: "Roofing",
  "appliance-repair": "Appliance repair",
  handyman: "Handyman",
  cleaning: "Cleaning",
  "pest-control": "Pest control",
  landscaping: "Landscaping",
};

function readSavedService(): string | null {
  try {
    const saved = window.localStorage.getItem(SERVICE_KEY);
    return saved && SERVICE_SLUGS.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function RequestQuoteForm() {
  const search = useSearchParams();
  const fromLink = useCallback((key: string) => search.get(key), [search]);
  return <QuoteRequestForm initial={{ fromLink }} />;
}

/**
 * The request form itself. `initial` says where its starting values come from:
 * the link on the request page, or what the visitor typed on the home page
 * before it opened in place. Either way nothing here reads the address bar, so
 * the same form can open without the page changing.
 */
export function QuoteRequestForm({
  initial,
}: {
  initial: {
    fromLink: (key: string) => string | null;
    onDone?: () => void;
    /** "window" drops the page-sized frame, for opening over the home page. */
    surface?: "page" | "window";
  };
}) {
  const fromLink = initial.fromLink;
  const { t, tOr, locale } = useT();
  // A city named in the link (?city=Kent, OH) is read once and held as a plain
  // string, so it can be a stable dependency below without re-running effects.
  const cityFromLink = fromLink("city") ?? "";
  const { user } = useAuth();
  const [status, setStatus] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  // The customer number a visitor without an account is given when they send.
  const [guestNumber, setGuestNumber] = useState<number | null>(null);
  const [uploadWarning, setUploadWarning] = useState<string | null>(null);
  // The live cost estimate: recomputed as the customer describes the job or
  // changes the service, so the figure always matches what they have entered.
  const [estimate, setEstimate] = useState<CostEstimate | null>(null);
  const [categorySlug, setCategorySlug] = useState(fromLink("service") ?? "plumbing");
  const [description, setDescription] = useState(() => fromLink("job") ?? "");
  // What the customer tapped in the quick questions about the job. It is kept
  // to the chosen service, so changing the service starts the questions over.
  const [answers, setAnswers] = useState<JobAnswers>({});
  // The questions popup. It opens by itself when the customer arrives already
  // knowing what they need (they typed "cleaning" on the home page, or came from
  // a service page), and any time from the "Change" and "Answer a few questions"
  // buttons in the form.
  const [asking, setAsking] = useState(false);
  const askedRef = useRef(false);
  // A customer can say the job cannot wait. The flag is always the customer's.
  const [emergency, setEmergency] = useState(false);
  // The details a signed-in customer already gave us, used to fill the form.
  // The city a link arrived with (?city=Kent, OH) is a real choice, not a
  // default, so it seeds the form and is not overwritten by a saved profile.
  const [prefill, setPrefill] = useState({
    name: "",
    email: "",
    phone: "",
    city: cityFromLink,
    address: "",
  });
  // The photos chosen so far, held locally until the request is sent: the job
  // does not exist yet, and a file has to belong to a job.
  const [media, setMedia] = useState<PendingMedia[]>([]);
  // Where the customer's chosen address is, kept only so an emergency can be
  // routed by distance. Not shown anywhere.
  const [jobPoint, setJobPoint] = useState<{ lat: number; lng: number } | null>(null);
  // What the customer is willing to spend. This is what lets a professional
  // judge a job before spending an afternoon on it, and it is entirely
  // optional: "not sure" is a real answer and leaves the range empty.
  const [budgetId, setBudgetId] = useState<string>("");
  const [customMin, setCustomMin] = useState("");
  const [customMax, setCustomMax] = useState("");
  // A job started here is kept on the device until it is sent, so signing up
  // halfway through does not lose what was typed. Read once on the client only:
  // during server rendering there is no storage, and reading it there would
  // make the first paint disagree with the browser.
  const draftLoaded = useRef(false);
  const [hadDraft, setHadDraft] = useState(false);

  useEffect(() => {
    if (draftLoaded.current) return;
    draftLoaded.current = true;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(JOB_DRAFT_KEY);
    } catch {
      raw = null;
    }
    const draft = readJobDraft(raw);
    if (!draft) return;
    // The link a visitor arrived with is newer than anything saved earlier, so
    // it wins where it says something.
    if (!fromLink("service") && draft.categorySlug && SERVICE_SLUGS.includes(draft.categorySlug)) {
      setCategorySlug(draft.categorySlug);
    }
    if (draft.description) setDescription(draft.description);
    // Answers belong to the service they were given for; a link naming a
    // different service starts the questions fresh.
    if (!fromLink("service") || fromLink("service") === draft.categorySlug) setAnswers(draft.answers);
    setPrefill((p) => ({
      ...p,
      city: p.city || draft.city,
      address: p.address || draft.address,
    }));
    if (draft.lat != null && draft.lng != null) setJobPoint({ lat: draft.lat, lng: draft.lng });
    if (draft.emergency) setEmergency(true);
    if (draft.budgetId) setBudgetId(draft.budgetId);
    if (draft.customMin) setCustomMin(draft.customMin);
    if (draft.customMax) setCustomMax(draft.customMax);
    setHadDraft(true);
    // Runs once: the form is the thing being restored, not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ask the quick questions first when a service came with the visit, unless a
  // saved draft already holds answers for that same service.
  useEffect(() => {
    if (askedRef.current) return;
    askedRef.current = true;
    const linked = fromLink("service");
    if (!linked || !SERVICE_SLUGS.includes(linked) || questionsFor(linked).length === 0) return;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(JOB_DRAFT_KEY);
    } catch {
      raw = null;
    }
    const draft = readJobDraft(raw);
    if (draft && draft.categorySlug === linked && Object.keys(draft.answers).length > 0) return;
    setAsking(true);
    // Runs once, when the form opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the draft current while it is being filled in. Once the customer is
  // signed in their account holds the details, so the copy is only a fallback
  // and is cleared as soon as the request is sent.
  useEffect(() => {
    if (!draftLoaded.current) return;
    try {
      window.localStorage.setItem(
        JOB_DRAFT_KEY,
        JSON.stringify({
          categorySlug,
          description,
          city: prefill.city,
          address: prefill.address,
          emergency,
          budgetId,
          customMin,
          customMax,
          lat: jobPoint?.lat ?? null,
          lng: jobPoint?.lng ?? null,
          answers,
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // Private browsing refuses storage; the form simply is not remembered.
    }
  }, [categorySlug, description, answers, prefill.city, prefill.address, emergency, budgetId, customMin, customMax, jobPoint]);

  function resolveBudget(): BudgetRange {
    if (budgetId === "custom") {
      return {
        minCents: parseDollarsToCents(customMin),
        maxCents: parseDollarsToCents(customMax),
      };
    }
    const preset = BUDGET_PRESETS.find((p) => p.id === budgetId);
    if (!preset) return { minCents: null, maxCents: null };
    return {
      minCents: preset.minDollars * 100,
      maxCents: preset.maxDollars == null ? null : preset.maxDollars * 100,
    };
  }

  const profile = useQuery({
    queryKey: ["my-profile", user?.id],
    enabled: !!user,
    queryFn: getMyProfile,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!user) return;
    const saved = profile.data;
    setPrefill({
      name: saved?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "",
      email: user.email ?? "",
      phone: saved?.phone ?? "",
      city: cityFromLink || saved?.city || "",
      address: saved?.address ?? "",
    });
  }, [user, profile.data, cityFromLink]);

  // Reuse the service chosen last time, unless this visit names one in the
  // link (?service=roofing) or the customer changes it here.
  useEffect(() => {
    const linkedService = fromLink("service");
    if (linkedService && SERVICE_SLUGS.includes(linkedService)) return;
    const saved = readSavedService();
    if (saved) setCategorySlug(saved);
  }, [fromLink]);

  function chooseService(slug: string) {
    if (slug !== categorySlug) setAnswers({});
    setCategorySlug(slug);
    try {
      window.localStorage.setItem(SERVICE_KEY, slug);
    } catch {
      // A browser that blocks storage still works; the pick just is not kept.
    }
  }

  // Recompute the estimate whenever the description, service or urgency changes.
  useEffect(() => {
    const urgency = emergency ? "emergency" : undefined;
    // The estimate reads what was tapped as well as what was typed.
    setEstimate(estimateJob({ text: composeDescription(categorySlug, answers, description), categorySlug, urgency }));
  }, [description, answers, categorySlug, emergency]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const supabase = getSupabase();
    if (!supabase) {
      setStatus("error");
      setError(t("req.errNoBackend"));
      return;
    }
    const form = new FormData(e.currentTarget);
    setStatus("submitting");
    setError(null);
    const budget = resolveBudget();
    const budgetProblem = validateBudgetRange(budget.minCents, budget.maxCents);
    if (budgetProblem) {
      setStatus("error");
      setError(budgetProblem);
      return;
    }
    // No account needed: a visitor's request is saved through one checked door
    // and they get a customer number. Signing up later with the same email brings
    // the request into their account.
    if (!user) {
      const slug = String(form.get("category_slug") ?? "plumbing");
      const { data: number, error: guestError } = await supabase.rpc("submit_guest_request", {
        p: {
          category_slug: slug,
          description: composeDescription(slug, answers, String(form.get("description") ?? "")),
          customer_name: String(form.get("customer_name") ?? ""),
          customer_email: String(form.get("customer_email") ?? ""),
          customer_phone: String(form.get("customer_phone") ?? ""),
          city: String(form.get("city") ?? ""),
          customer_address: String(form.get("customer_address") ?? ""),
          is_emergency: emergency,
          lat: jobPoint?.lat ?? null,
          lng: jobPoint?.lng ?? null,
          budget_min_cents: budget.minCents,
          budget_max_cents: budget.maxCents,
        },
      });
      if (guestError || typeof number !== "number") {
        setStatus("error");
        setError(guestError?.message ?? t("req.errSave"));
        return;
      }
      setGuestNumber(number);
      setStatus("done");
      try {
        window.localStorage.removeItem(JOB_DRAFT_KEY);
      } catch {
        // Nothing to clear if storage is unavailable.
      }
      return;
    }
    const { data: created, error: insertError } = await supabase
      .from("quote_requests")
      .insert({
        category_slug: String(form.get("category_slug") ?? "plumbing"),
        // The chosen details go to the professionals ahead of the customer's own words.
        description: composeDescription(
          String(form.get("category_slug") ?? "plumbing"),
          answers,
          String(form.get("description") ?? ""),
        ),
        customer_name: String(form.get("customer_name") ?? ""),
        customer_email: String(form.get("customer_email") ?? ""),
        customer_phone: String(form.get("customer_phone") ?? "") || null,
        city: String(form.get("city") ?? ""),
        customer_address: String(form.get("customer_address") ?? "") || null,
        customer_user_id: user.id,
        is_emergency: emergency,
        // The picked address's point, so an emergency goes to the nearest crew.
        lat: jobPoint?.lat ?? null,
        lng: jobPoint?.lng ?? null,
        budget_min_cents: budget.minCents,
        budget_max_cents: budget.maxCents,
        budget_set_at:
          budget.minCents == null && budget.maxCents == null ? null : new Date().toISOString(),
      })
      .select("id")
      .single();
    if (insertError || !created) {
      setStatus("error");
      setError(insertError ? insertError.message : t("req.errSave"));
      return;
    }
    // The job now exists, so its photos can be attached to it. A file that
    // fails here does not lose the request: the request is already saved, and
    // the customer is told which part did not go through.
    const failed: string[] = [];
    for (const item of media) {
      try {
        await uploadRequestMedia({ requestId: created.id as string, file: item.file });
      } catch {
        failed.push(item.file.name);
      }
    }
    if (failed.length > 0) {
      setUploadWarning(t("req.uploadWarn", { files: failed.join(", ") }));
    }
    setStatus("done");
    try {
      window.localStorage.removeItem(JOB_DRAFT_KEY);
    } catch {
      // Nothing to clear if storage is unavailable.
    }
  }

  // The chosen service's name in the customer's language, for the questions.
  const serviceLabel = tOr(`svc.${categorySlug}`, SERVICE_NAMES[categorySlug] ?? "service");

  if (status === "done" && guestNumber !== null) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center shadow-sm" data-testid="guest-sent">
        <h2 className="mb-2 font-display text-2xl font-semibold">{t("req.in")}</h2>
        <p className="text-sm text-muted-foreground">{t("req.prosSee")}</p>
        <div className="mx-auto my-5 max-w-[320px] rounded-xl border-2 border-dashed border-primary bg-muted/40 px-5 py-4">
          <span className="block text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground">
            {t("req.custNumber")}
          </span>
          <strong className="block font-display text-[34px] font-bold tabular-nums">{guestNumber}</strong>
          <span className="block text-[12px] text-muted-foreground">{t("req.writeDown")}</span>
        </div>
        <p className="mx-auto mb-5 max-w-[420px] text-sm text-foreground/80">
          {t("req.createIntroA")}<strong>{prefill.email}</strong>{t("req.createIntroB")}
        </p>
        <div className="flex flex-col items-center gap-2">
          <Link
            href="/register"
            onClick={() => initial.onDone?.()}
            className="flex h-12 w-full max-w-[320px] items-center justify-center rounded-md bg-accent text-sm font-bold text-accent-foreground hover:bg-accent/90"
          >
            {t("req.createMy")}
          </Link>
          <Link href="/" onClick={() => initial.onDone?.()} className="text-sm font-bold text-primary hover:underline">
            {t("req.later")}
          </Link>
        </div>
      </div>
    );
  }

  if (status === "done") {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#E6F4EA]">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#2E9E4F" strokeWidth="3" aria-hidden="true">
            <path d="m5 13 4 4 10-10" />
          </svg>
        </div>
        <h2 className="mb-2 font-display text-2xl font-semibold">{t("req.in")}</h2>
        <p className="mb-6 text-sm text-muted-foreground">
          {media.length > 0
            ? media.length === 1 ? t("req.respondPhoto") : t("req.respondPhotos")
            : t("req.respondPlain")}
        </p>
        {uploadWarning ? (
          <p role="alert" className="mb-5 rounded-md bg-[#FFF4E5] px-4 py-3 text-left text-[13px] text-[#B26A00]">
            {uploadWarning}
          </p>
        ) : null}
        <Link
          href="/"
          onClick={() => initial.onDone?.()}
          className="rounded-md bg-primary px-6 py-3 text-sm font-bold text-primary-foreground hover:bg-primary/90"
        >
          {t("req.backHome")}
        </Link>
      </div>
    );
  }

  return (
    <>
    <form
      id="quote-form"
      onSubmit={onSubmit}
      className={
        initial.surface === "window"
          ? "bg-card"
          : "rounded-xl border border-border bg-card p-8 shadow-sm"
      }
    >
      <h1 className="mb-1 font-display text-2xl font-semibold">{t("req.title")}</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        {t("req.intro")}
      </p>
      {hadDraft ? (
        <p
          role="status"
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-md bg-[#E9F1FB] px-3.5 py-2.5 text-[12.5px] text-foreground/80"
        >
          <span>{t("req.draftKept")}</span>
          <button
            type="button"
            onClick={() => {
              setHadDraft(false);
              try {
                window.localStorage.removeItem(JOB_DRAFT_KEY);
              } catch {
                // Nothing to clear if storage is unavailable.
              }
            }}
            className="font-bold text-primary hover:underline"
          >
            {t("req.startNew")}
          </button>
        </p>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">{t("req.service")}</span>
          <select
            name="category_slug"
            value={categorySlug}
            onChange={(event) => chooseService(event.target.value)}
            className={inputClass}
          >
            {SERVICE_SLUGS.map((slug) => (
              <option key={slug} value={slug}>
                {tOr(`svc.${slug}`, SERVICE_NAMES[slug] ?? slug)}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">{t("req.city")}</span>
          <CitySelect
            name="city"
            required
            placeholder={t("req.chooseCity")}
            value={prefill.city || ""}
            onChange={(city) => setPrefill((p) => ({ ...p, city }))}
            className={inputClass}
          />
        </label>
        {questionsFor(categorySlug).length > 0 ? (
          <div className="sm:col-span-2">
            <JobSummary
              categorySlug={categorySlug}
              serviceName={serviceLabel}
              answers={cleanAnswers(categorySlug, answers)}
              onOpen={() => setAsking(true)}
            />
          </div>
        ) : null}
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">{t("req.serviceAddress")}</span>
          <AddressInput
            name="customer_address"
            value={prefill.address}
            onChange={(value) => setPrefill((p) => ({ ...p, address: value }))}
            onPick={(suggestion) => {
              // The job's point is what sends an emergency to the nearest crew.
              // It is saved with the request and never shown to a professional.
              setJobPoint(
                typeof suggestion.lat === "number" && typeof suggestion.lng === "number"
                  ? { lat: suggestion.lat, lng: suggestion.lng }
                  : null,
              );
              setPrefill((p) => ({
                ...p,
                address: suggestion.label,
                // The picked address already knows its city, in the form the
                // app matches on ("Akron, OH"), so filling it in is what lets
                // the request reach pros serving that city. It only fills the
                // city when the customer has not already chosen one.
                city: p.city ? p.city : suggestion.cityLabel,
              }));
            }}
            placeholder={t("req.addressPlaceholder")}
            className={inputClass}
          />
          <span className="mt-1 block text-[11.5px] text-muted-foreground">
            {t("req.addressHelp")}
          </span>
        </label>
        <div className="sm:col-span-2">
          <MediaPicker
            media={media}
            onChange={setMedia}
            disabled={!user}
            disabledNote={t("req.signInPhotos")}
          />
        </div>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">
            {hasAnswers(categorySlug, answers) ? t("req.anythingElse") : t("req.describeJob")}
          </span>
          <textarea
            name="description"
            required={!hasAnswers(categorySlug, answers)}
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={
              hasAnswers(categorySlug, answers) ? t("req.placeholderWith") : t("req.placeholderNone")
            }
            className="w-full rounded-md border border-input bg-input px-3 py-2.5 text-sm outline-none ring-ring focus:ring-2"
          />
        </label>
        <div className="sm:col-span-2">
          <label
            className={`mt-3 flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${
              emergency ? "border-[#E8A0A0] bg-[#FDECEA]" : "border-border bg-muted/40"
            }`}
          >
            <input
              type="checkbox"
              name="is_emergency"
              checked={emergency}
              onChange={(event) => setEmergency(event.target.checked)}
              className="mt-0.5 h-4 w-4 flex-none"
              data-testid="emergency-toggle"
            />
            <span>
              <span className="block text-[13.5px] font-bold text-foreground">
                {t("req.emergencyTitle")}
              </span>
              <span className="mt-0.5 block text-[12px] text-muted-foreground">
                {t("req.emergencyText")}
              </span>
            </span>
          </label>
          {estimate && (
            <div
              className="mt-3 rounded-lg border border-border bg-muted/40 p-4"
              data-testid="estimate-panel"
            >
              <p className="mb-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                {t("req.estimateTitle")}
              </p>
              <p className="font-display text-[24px] font-bold tabular-nums text-foreground">
                {formatEstimateRange(estimate.lowCents, estimate.highCents)}
              </p>
              <p className="mt-0.5 text-[13px] text-foreground/80">
                {locale === "en"
                  ? estimate.summary
                  : t("req.estimateSummary", { range: formatEstimateRange(estimate.lowCents, estimate.highCents) })}
              </p>
              {estimate.emergency ? (
                <p className="mt-1 text-[12px] font-bold text-[#B35C00]">
                  {t("req.estimateEmergency")}
                </p>
              ) : null}
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted-foreground">
                {locale === "en" ? estimate.note : t("req.estimateNote")}
              </p>
            </div>
          )}
        </div>
        <div className="sm:col-span-2">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">
            {t("req.budgetQuestion")}
          </span>
          <div className="flex flex-wrap gap-2">
            {BUDGET_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setBudgetId(budgetId === preset.id ? "" : preset.id)}
                className={
                  "h-[38px] rounded-full border px-4 text-[13px] font-bold " +
                  (budgetId === preset.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground/80 hover:bg-muted")
                }
              >
                {t(`budget.${preset.id}` as MessageKey)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setBudgetId(budgetId === "custom" ? "" : "custom")}
              className={
                "h-[38px] rounded-full border px-4 text-[13px] font-bold " +
                (budgetId === "custom"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground/80 hover:bg-muted")
              }
            >
              {t("req.enterAmount")}
            </button>
            <button
              type="button"
              onClick={() => setBudgetId("")}
              className={
                "h-[38px] rounded-full border px-4 text-[13px] font-bold " +
                (budgetId === ""
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground/80 hover:bg-muted")
              }
            >
              {t("req.notSure")}
            </button>
          </div>
          {budgetId === "custom" && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                inputMode="numeric"
                value={customMin}
                onChange={(event) => setCustomMin(event.target.value)}
                placeholder={t("req.atLeast")}
                aria-label={t("req.lowest")}
                className={inputClass + " max-w-[160px]"}
              />
              <span className="text-sm text-muted-foreground">{t("req.to")}</span>
              <input
                inputMode="numeric"
                value={customMax}
                onChange={(event) => setCustomMax(event.target.value)}
                placeholder={t("req.atMost")}
                aria-label={t("req.highest")}
                className={inputClass + " max-w-[160px]"}
              />
            </div>
          )}
          <span className="mt-2 block text-[11.5px] text-muted-foreground">
            {t("req.budgetHelp")}
          </span>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">{t("req.yourName")}</span>
          <input
            name="customer_name"
            required
            value={prefill.name}
            onChange={(event) => setPrefill((p) => ({ ...p, name: event.target.value }))}
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">{t("req.email")}</span>
          <input
            name="customer_email"
            type="email"
            required
            value={prefill.email}
            onChange={(event) => setPrefill((p) => ({ ...p, email: event.target.value }))}
            className={inputClass}
          />
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-1.5 block text-xs font-bold text-foreground/70">{t("req.phone")}</span>
          <input
            name="customer_phone"
            type="tel"
            required={!user}
            value={prefill.phone}
            onChange={(event) => setPrefill((p) => ({ ...p, phone: event.target.value }))}
            className={inputClass}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-md bg-[#FDECEA] px-4 py-3 text-sm text-[#D93025]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "submitting"}
        className="mt-6 h-[50px] w-full rounded-md bg-accent font-display text-base font-semibold text-accent-foreground hover:bg-accent/90 disabled:opacity-60"
      >
        {status === "submitting" ? t("req.sending") : t("req.send")}
      </button>
      {!user ? (
        <p className="mt-3 rounded-lg border border-border bg-muted/40 px-4 py-3 text-center text-[13px] leading-relaxed text-muted-foreground">
          <strong className="text-foreground">{t("req.noAccount")}</strong> {t("req.noAccountText")}{" "}
          <Link href="/login" className="font-bold text-primary hover:underline">
            {t("req.haveAccount")}
          </Link>
        </p>
      ) : null}
      <p className="mt-3 text-center text-xs text-muted-foreground">
        {t("req.noObligation")}
      </p>
    </form>
    {asking ? (
      <JobQuestionsDialog
        key={categorySlug}
        categorySlug={categorySlug}
        serviceName={serviceLabel}
        initial={answers}
        onDone={(next) => {
          setAnswers(cleanAnswers(categorySlug, next));
          setAsking(false);
        }}
      />
    ) : null}
    </>
  );
}

export function RequestQuotePage() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader />
      <main className="mx-auto w-full max-w-[720px] flex-1 px-6 py-12">
        <RequestQuoteForm />
      </main>
      <SiteFooter />
    </div>
  );
}
