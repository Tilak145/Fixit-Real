"use client";

import { UpcomingVisit } from "@/components/fixit/upcoming-visit";
import { NotificationBell } from "@/components/fixit/notification-bell";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { MapPin, ChevronDown, UserRound, Wrench, LogIn, LayoutDashboard } from "lucide-react";
import { useWaitingQuotes } from "@/lib/waiting-quotes";
import { useUnreadMessages } from "@/lib/unread-messages";
import { PROPERTY_LINKS_PUBLIC, SITE_EMAIL, SITE_IN_TESTING, SITE_PHONE, SITE_PHONE_HREF } from "@/lib/site-contact";
import { ProWindow, type ProWindowMode } from "@/components/fixit/pro-window";
import { FixItLogo } from "./logo";
import { useAuth } from "@/lib/auth-context";
import { useIsPro } from "@/lib/landing";
import { ComingSoonCities, useCities } from "@/components/fixit/city-select";
import { rememberCity, readRememberedCity, resolveCity } from "@/lib/city-choice";
import { LanguageSwitcher, useT } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/messages/en";

/**
 * The "where are you shopping?" control.
 *
 * Picking a city takes the visitor to the home page with that city applied, so
 * the top pros shown and the hero search both follow it, and remembers the
 * choice for next time. The label starts from whatever the page already knows
 * (the home page resolves a city from the URL) so the first paint matches the
 * server and does not flicker; only after mount does it fall back to the
 * remembered city when the page named none.
 */
function CityPicker({ city }: { city?: string | null }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useT();
  const { cities } = useCities();
  const active = cities.filter((entry) => entry.is_active).map((entry) => entry.label);
  const activeKey = active.join("|");
  const [selected, setSelected] = useState<string>(city ?? active[0] ?? "");

  useEffect(() => {
    // A city the page named (a shared link, say) always wins over memory.
    if (city) {
      setSelected(city);
      // Remember it too, so the next page in the visit agrees with this one
      // even when the link that carried it did not go through this control.
      rememberCity(city);
      return;
    }
    // Any page may arrive with ?city=Kent, OH. Reading it from the URL here
    // keeps every header consistent without every page having to pass it down.
    let fromUrl: string | null = null;
    try {
      fromUrl = new URLSearchParams(window.location.search).get("city");
    } catch {
      fromUrl = null;
    }
    const resolved = resolveCity(active, fromUrl, readRememberedCity());
    setSelected(resolved ?? "");
    if (fromUrl && resolved === fromUrl) rememberCity(fromUrl);
    // activeKey stands in for the list so the effect does not re-run on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city, activeKey]);

  if (active.length === 0) return null;

  function choose(label: string) {
    setSelected(label);
    rememberCity(label);
    // On a service's list the visitor stays there and sees the new city's
    // professionals; anywhere else the home page shows the city.
    const base = pathname?.startsWith("/services/") ? pathname : "/";
    router.push(base + "?city=" + encodeURIComponent(label));
  }

  return (
    <span className="relative hidden items-center lg:flex">
      <MapPin className="pointer-events-none absolute left-3 h-4 w-4 text-accent" aria-hidden="true" />
      <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
      <select
        aria-label={t("nav.chooseCity")}
        value={selected}
        onChange={(event) => {
          if (event.target.value) choose(event.target.value);
        }}
        className="h-9 w-[190px] appearance-none truncate rounded-md border border-border bg-card pl-9 pr-8 text-sm font-semibold text-foreground/80 outline-none ring-ring hover:border-primary focus:ring-2"
      >
        {active.map((label) => (
          <option key={label} value={label}>
            {label}
          </option>
        ))}
        <ComingSoonCities />
      </select>
    </span>
  );
}

/**
 * The one door for professionals.
 *
 * There used to be two links side by side — "For Businesses" and "Pro
 * Dashboard" — that did nearly the same thing, and the second dropped a
 * newcomer on a sign-in form with no explanation. Now a single "For
 * businesses" menu says both things plainly: join, or sign in to the
 * dashboard you already have.
 */
function BusinessMenu({ onChoose }: { onChoose: (mode: Exclude<ProWindowMode, null>) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onDocumentDown(event: MouseEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocumentDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocumentDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3.5 py-2.5 text-sm font-bold text-primary-foreground hover:bg-primary/90 sm:px-5"
      >
        <span className="sm:hidden">{t("nav.joinAsProShort")}</span>
        <span className="hidden sm:inline">{t("nav.joinAsPro")}</span>
        <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(320px,calc(100vw-2rem))] rounded-xl border border-border bg-card p-2 shadow-xl">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onChoose("join");
            }}
            className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-muted"
          >
            <span className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg bg-[#E9F1FB] text-primary">
              <Wrench className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              <strong className="block text-[14px] text-secondary">{t("biz.joinTitle")}</strong>
              <span className="block text-[12.5px] leading-snug text-muted-foreground">
                {t("biz.joinText")}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onChoose("signin");
            }}
            className="flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-muted"
          >
            <span className="mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-lg bg-muted text-secondary">
              <LogIn className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>
              <strong className="block text-[14px] text-secondary">{t("biz.signinTitle")}</strong>
              <span className="block text-[12.5px] leading-snug text-muted-foreground">
                {t("biz.signinText")}
              </span>
            </span>
          </button>
          {PROPERTY_LINKS_PUBLIC ? (
            <Link href="/manage" onClick={() => setOpen(false)} className="mt-1 block border-t border-border px-3 py-2.5 hover:bg-muted">
              <strong className="block text-[14px] text-secondary">{t("biz.landlordTitle")}</strong>
              <span className="block text-[12.5px] leading-snug text-muted-foreground">
                {t("biz.landlordText")}
              </span>
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * A link to a section of the home page, such as "How It Works".
 *
 * A plain link to "/#how-it-works" does nothing when the address already ends
 * in that anchor, so a second click after scrolling away looked broken, and it
 * also threw away the chosen city. On the home page this scrolls to the section
 * itself and keeps the rest of the address; elsewhere it is an ordinary link.
 */
function SectionLink({ id, className, children }: { id: string; className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <Link
      href={`/#${id}`}
      className={className}
      onClick={(event) => {
        if (pathname !== "/" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const section = document.getElementById(id);
        if (!section) return;
        event.preventDefault();
        section.scrollIntoView({ block: "start" });
        window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#${id}`);
      }}
    >
      {children}
    </Link>
  );
}

/**
 * A slim notice above the header while FixIt is still being tested, so nobody
 * mistakes an early version for the finished service. Turn it off with
 * SITE_IN_TESTING in lib/site-contact.ts.
 */
function TestingBanner() {
  const { t } = useT();
  if (!SITE_IN_TESTING) return null;
  return (
    <div
      role="status"
      data-testid="testing-banner"
      className="border-b border-[#EBD38F] bg-[#FFF3D6] px-4 py-1.5 text-center text-[12.5px] leading-snug text-[#6B4300]"
    >
      <strong className="mr-1.5 rounded bg-[#6B4300] px-1.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[#FFF3D6]">
        {t("testing.badge")}
      </strong>
      {t("testing.text")}{" "}
      <a
        href={`mailto:${SITE_EMAIL}?subject=${encodeURIComponent("FixIt testing feedback")}`}
        className="font-bold underline underline-offset-2 hover:text-black"
      >
        {t("testing.report")}
      </a>
    </div>
  );
}

export function SiteHeader({ city }: { city?: string | null } = {}) {
  // Signed-out visitors keep the plain Log in / Join as a Pro links, so the
  // page renders the same before the session is known.
  const { status, signOut } = useAuth();
  const { t } = useT();
  // Joining or signing in opens over the page instead of leaving it.
  const [proWindow, setProWindow] = useState<ProWindowMode>(null);
  const signedIn = status === "authenticated";
  // A professional's own door is their dashboard; everyone else has an account page.
  const isPro = useIsPro();
  const pathname = usePathname();
  const waiting = useWaitingQuotes(signedIn && !isPro);
  const unread = useUnreadMessages(signedIn);

  return (
    <>
    <TestingBanner />
    <header className="sticky top-0 z-40 border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1280px] items-center gap-3 px-4 py-4 sm:gap-8 sm:px-6">
        <FixItLogo />
        <nav className="hidden items-center gap-7 whitespace-nowrap text-sm font-semibold text-foreground/80 md:flex">
          <Link href="/" className={pathname === "/" ? "text-primary" : "hover:text-primary"}>
            {t("nav.home")}
          </Link>
          <SectionLink id="how-it-works" className="hover:text-primary">
            {t("nav.howItWorks")}
          </SectionLink>
          <SectionLink id="services" className="hover:text-primary">
            {t("nav.services")}
          </SectionLink>
          {/* Narrower screens have no room; the Join menu and the footer carry the link there. */}
          {PROPERTY_LINKS_PUBLIC ? (
            <Link href="/manage" className="hidden hover:text-primary min-[1100px]:inline">
              {t("nav.landlords")}
            </Link>
          ) : null}
        </nav>
        {/* Angi's arrangement: location, sign-in, join. */}
        <div className="ml-auto flex items-center gap-2.5 sm:gap-4">
          <CityPicker city={city} />
          <LanguageSwitcher className="hidden md:inline-flex" />
          {signedIn ? (
            <>
              {isPro ? (
                <Link
                  href="/pro/dashboard"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-bold text-foreground/80 hover:text-primary"
                >
                  <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                  {t("nav.dashboard")}
                  {unread.total > 0 ? (
                    <span
                      className="ml-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#FF8A00] px-1.5 text-[11px] font-bold text-white"
                      aria-label={t(unread.total === 1 ? "nav.newMessage" : "nav.newMessages", { n: unread.total })}
                    >
                      {unread.total}
                    </span>
                  ) : null}
                </Link>
              ) : (
                <Link
                  href="/account"
                  className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-bold text-foreground/80 hover:text-primary"
                >
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                  {t("nav.myAccount")}
                  {waiting.count + unread.total > 0 ? (
                    <span
                      className="ml-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#FF8A00] px-1.5 text-[11px] font-bold text-white"
                      aria-label={t("nav.newCount", { n: waiting.count + unread.total })}
                    >
                      {waiting.count + unread.total}
                    </span>
                  ) : null}
                </Link>
              )}
              <NotificationBell customer={!isPro} home={isPro ? "/pro/dashboard" : "/account"} />
              {/* Signed in, the primary button is the way out. Offering "Join"
                  to someone who already has an account reads as a bug. */}
              <button
                type="button"
                onClick={() => void signOut()}
                className="whitespace-nowrap rounded-full border border-border px-3 py-2.5 text-sm font-bold text-foreground/80 hover:border-primary hover:text-primary sm:px-5"
              >
                {t("nav.signOut")}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="whitespace-nowrap text-sm font-bold text-foreground/80 hover:text-primary">
                {t("nav.logIn")}
              </Link>
              {/* Phones have no room for both; the log-in page links to sign-up. */}
              <span aria-hidden="true" className="hidden text-border sm:inline">
                |
              </span>
              <Link
                href="/register"
                className="hidden whitespace-nowrap text-sm font-bold text-foreground/80 hover:text-primary sm:inline"
              >
                {t("nav.signUp")}
              </Link>
              {/* The pro door sits in the header itself, as on Angi: join, or
                  the dashboard if the business already exists. */}
              <BusinessMenu onChoose={setProWindow} />
            </>
          )}
        </div>
      </div>
      <ProWindow mode={proWindow} onClose={() => setProWindow(null)} />
      <UpcomingVisit />
    </header>
    </>
  );
}

export function SiteFooter() {
  const { t } = useT();
  return (
    <footer className="bg-foreground py-12 text-[#9FB0C4]">
      <div className="mx-auto grid max-w-[1280px] grid-cols-2 gap-x-8 gap-y-10 px-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="col-span-2 lg:col-span-1">
          <FixItLogo dark />
          <p className="mt-3 max-w-[280px] text-sm leading-relaxed">
            {t("footer.tagline")}
          </p>
          <LanguageSwitcher dark className="mt-4" />
        </div>
        <div>
          <strong className="mb-3 block text-sm text-white">{t("footer.services")}</strong>
          {["plumbing", "electrical", "hvac", "roofing", "cleaning"].map((slug) => (
            <Link
              key={slug}
              href={`/services/${slug}`}
              className="mb-2 block text-sm hover:text-white"
            >
              {t(`svc.${slug}` as MessageKey)}
            </Link>
          ))}
        </div>
        <div>
          <strong className="mb-3 block text-sm text-white">{t("footer.company")}</strong>
          <SectionLink id="how-it-works" className="mb-2 block text-sm hover:text-white">
            {t("nav.howItWorks")}
          </SectionLink>
          <Link href="/help" className="mb-2 block text-sm hover:text-white">
            {t("footer.commonQuestions")}
          </Link>
          <Link href="/for-businesses" className="mb-2 block text-sm hover:text-white">
            {t("footer.joinAsPro")}
          </Link>
          {PROPERTY_LINKS_PUBLIC ? (
            <Link href="/manage" className="mb-2 block text-sm hover:text-white">
              {t("footer.landlords")}
            </Link>
          ) : null}
          <Link href="/account" className="mb-2 block text-sm hover:text-white">
            {t("footer.myAccount")}
          </Link>
          <Link href="/pro/dashboard" className="mb-2 block text-sm hover:text-white">
            {t("footer.proSignIn")}
          </Link>
        </div>
        <div className="col-span-2 lg:col-span-1">
          <strong className="mb-3 block text-sm text-white">{t("footer.getInTouch")}</strong>
          <a href={`mailto:${SITE_EMAIL}`} className="mb-2 block text-sm hover:text-white">
            {SITE_EMAIL}
          </a>
          <a href={SITE_PHONE_HREF} className="mb-2 block text-sm hover:text-white">
            {SITE_PHONE}
          </a>
        </div>
      </div>
      <div className="mx-auto mt-10 flex max-w-[1280px] flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 px-6 pt-6 text-[13px]">
        {[
          ["/policies/privacy", "footer.privacy"],
          ["/policies/terms", "footer.terms"],
          ["/policies/pro-agreement", "footer.proAgreement"],
          ["/policies/cookies", "footer.cookies"],
        ].map(([href, key]) => (
          <Link key={href} href={href} className="hover:text-white">
            {t(key as MessageKey)}
          </Link>
        ))}
        <span className="lg:ml-auto">{t("footer.copyright")}</span>
      </div>
    </footer>
  );
}
