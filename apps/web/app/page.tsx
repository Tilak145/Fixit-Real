import Link from "next/link";
import { ArrowRight, BadgeCheck, Check, FileText, Lock, MapPin, Star } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/fixit/site-chrome";
import { ProCard } from "@/components/fixit/pro-card";
import { AutoRefresh } from "@/components/fixit/auto-refresh";
import { FeaturedProCard } from "@/components/fixit/featured-pro-card";
import { featuredSeed, pickFeatured } from "@/lib/featured-pros";
import type { ProSummary } from "@/lib/fixit";
import { listCategories, listPros, listCategoryProCounts, resolveVisitorCity, isBackendConfigured } from "@/lib/fixit-server";
import { ServiceIcon, CORE_CATEGORIES } from "@/components/fixit/service-icons";
import { HeroSearch } from "@/components/fixit/hero-search";
import { getT } from "@/lib/i18n/server";
import type { MessageKey } from "@/lib/i18n/messages/en";

export const dynamic = "force-dynamic";

async function getHomeData(cityParam?: string) {
  if (!(await isBackendConfigured())) {
    return {
      configured: false as const,
      categories: CORE_CATEGORIES.map((c, i) => ({ ...c, icon: c.slug, sort_order: i, pros: 0, availableNow: 0 })),
      pros: [] as const,
      featured: [] as ProSummary[],
      cities: [] as { label: string; is_active: boolean }[],
      chosenCity: null as string | null,
    };
  }
  // Only the cities the owner has made bookable are offered here. The city the
  // visitor is shopping in is the one in the URL, else the one they picked
  // before, else the first city served.
  const { cities, chosenCity } = await resolveVisitorCity(cityParam);
  const cityFilter = chosenCity ? { city: chosenCity } : {};
  const [categories, localPros, counts, paidPros] = await Promise.all([
    listCategories(),
    // Top pros are the ones who cover the chosen city, so "near you" is true.
    listPros(cityFilter),
    listCategoryProCounts(chosenCity),
    // The featured spots: the plans that pay the most, in the chosen city.
    listPros({ ...cityFilter, plans: ["business", "professional"], paidOnly: true, limit: 60 }),
  ]);
  // Paying professionals on the same plan take turns, shuffled every half hour.
  const turnNow = new Date();
  const featured = pickFeatured(paidPros, { seed: featuredSeed(turnNow, chosenCity), now: turnNow });
  const featuredIds = new Set(featured.map((pro) => pro.id));
  // Always show at least the ten launch categories, in the design's order.
  const merged = CORE_CATEGORIES.map((c, i) => {
    const db = categories.find((d) => d.slug === c.slug);
    return {
      ...(db ?? { ...c, icon: c.slug, sort_order: i }),
      pros: counts[c.slug]?.total ?? 0,
      availableNow: counts[c.slug]?.availableNow ?? 0,
    };
  });
  const offered = cities.map((city) => ({ label: city.label, is_active: city.is_active }));
  return {
    configured: true as const,
    categories: merged,
    // A business in a featured spot is not listed a second time below.
    pros: localPros.filter((pro) => !featuredIds.has(pro.id)).slice(0, 4),
    featured,
    cities: offered,
    chosenCity,
  };
}

// The words live in lib/i18n/messages, so each can be shown in the visitor's language.
const STEPS: { title: MessageKey; text: MessageKey }[] = [
  { title: "home.step1Title", text: "home.step1Text" },
  { title: "home.step2Title", text: "home.step2Text" },
  { title: "home.step3Title", text: "home.step3Text" },
];

// Each of these is a rule the product enforces, not a marketing claim. Keep them
// that way: a line belongs here only if the site really does it.
const PROMISES: { icon: typeof BadgeCheck; title: MessageKey; text: MessageKey }[] = [
  { icon: BadgeCheck, title: "home.promise1Title", text: "home.promise1Text" },
  { icon: FileText, title: "home.promise2Title", text: "home.promise2Text" },
  { icon: Star, title: "home.promise3Title", text: "home.promise3Text" },
  { icon: Lock, title: "home.promise4Title", text: "home.promise4Text" },
];

// A trial: each service icon gets its own color. A service not listed here
// keeps the site's blue. The tinted square behind it is the same color at 13%.
const SERVICE_COLORS: Record<string, string> = {
  plumbing: "#1565C0",
  electrical: "#D97706",
  hvac: "#0891B2",
  "garage-doors": "#4F46E5",
  roofing: "#DC2626",
  "appliance-repair": "#7C3AED",
  handyman: "#EA580C",
  cleaning: "#0D9488",
  "pest-control": "#BE185D",
  landscaping: "#16A34A",
};

const PRO_BENEFITS: MessageKey[] = ["home.proBenefit1", "home.proBenefit2", "home.proBenefit3"];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string }>;
}) {
  const { city: cityParam } = await searchParams;
  const { locale, t, tOr } = await getT();
  const { configured, categories, pros, featured, cities, chosenCity } = await getHomeData(cityParam);
  // Point "see more" at a category that has professionals behind it.
  // Service links carry the city, so the list they open is that city's.
  const cityQuery = chosenCity ? `?city=${encodeURIComponent(chosenCity)}` : "";
  const browseHref = `/services/${(categories.find((c) => c.pros > 0) ?? categories[0]).slug}${cityQuery}`;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <AutoRefresh everyMinutes={2} />
      <SiteHeader city={chosenCity} />

      {/* Hero. The photo stops where the page content stops; on screens wider
          than that it becomes a rounded panel instead of stretching edge to edge. */}
      <section className="relative mx-auto w-full max-w-[1280px] overflow-hidden bg-secondary min-[1281px]:mt-4 min-[1281px]:rounded-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/e14a1b0b0af57e57cf93da2d6c9b64bbd74a0dc88e8d1c45c98610181f8d9b63.jpg"
          alt=""
          width={2688}
          height={1512}
          fetchPriority="high"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "linear-gradient(100deg, rgba(10,22,42,.94) 0%, rgba(10,22,42,.82) 45%, rgba(10,22,42,.5) 100%)",
          }}
        />
        <div className="relative mx-auto grid max-w-[1280px] items-center gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:grid-cols-[minmax(0,1fr)_416px] lg:gap-16 lg:py-6">
          <div className="text-white">
            {chosenCity ? (
              <p className="mb-3 flex items-center gap-2 text-sm font-bold text-[#F59A3D]">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                {t("home.servicesIn", { city: chosenCity })}
              </p>
            ) : null}
            <h1 className="mb-3 max-w-[440px] font-display text-[26px] font-bold leading-[1.1] tracking-tight sm:text-[30px] lg:text-[32px]">
              {t("home.heroTitle")}
            </h1>
            <p className="mb-5 max-w-[500px] text-[15px] leading-relaxed text-[#DCE6F2] sm:mb-6 sm:text-base">
              {t("home.heroText")}
            </p>
            <ul className="flex flex-wrap gap-x-5 gap-y-2 sm:gap-x-7">
              {(["home.point1", "home.point2", "home.point3", "home.point4"] as MessageKey[]).map((key) => (
                <li key={key} className="flex items-center gap-2 text-[15px] font-semibold">
                  <Check className="h-[18px] w-[18px] flex-none text-[#F59A3D]" aria-hidden="true" />
                  {t(key)}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-card p-5 text-card-foreground shadow-2xl sm:p-6">
            <h2 className="mb-1 font-display text-xl font-semibold">{t("home.getQuotesTitle")}</h2>
            <p className="mb-4 text-sm text-muted-foreground">{t("home.getQuotesText")}</p>
            <HeroSearch cities={cities} chosenCity={chosenCity} />
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="mx-auto w-full max-w-[1280px] scroll-mt-20 px-4 py-6 sm:px-6 lg:py-8">
        <h2 className="mb-0.5 font-display text-xl font-semibold sm:text-[22px]">{t("home.fixTitle")}</h2>
        <p className="mb-4 text-sm text-muted-foreground">{t("home.fixText")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-2.5 lg:grid-cols-5">
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={`/services/${c.slug}${cityQuery}`}
              className="group flex min-h-[52px] items-center gap-2.5 rounded-xl border border-border bg-card px-2.5 py-2 outline-none ring-ring transition hover:border-primary hover:shadow-md focus-visible:ring-2 sm:px-3"
            >
              <span
                className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-primary/10 text-primary"
                style={
                  SERVICE_COLORS[c.slug]
                    ? { color: SERVICE_COLORS[c.slug], backgroundColor: `${SERVICE_COLORS[c.slug]}22` }
                    : undefined
                }
              >
                <ServiceIcon name={c.slug} className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="font-display text-[13px] font-semibold leading-tight text-foreground sm:text-sm">{tOr(`svc.${c.slug}`, c.name)}</span>
                {/* A service with no pros yet opens its waitlist, so the card still leads somewhere. */}
                {/* Only professionals who can be reached this minute are counted,
                    so the card never promises someone who is not working. */}
                {c.availableNow > 0 ? (
                  <span className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[#1E7B3C]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#2E9E4F]" aria-hidden="true" />
                    {t("home.availableNow", { n: c.availableNow })}
                  </span>
                ) : c.pros > 0 ? (
                  <span className="mt-0.5 text-xs text-muted-foreground">
                    {t(c.pros === 1 ? "home.localPro" : "home.localPros", { n: c.pros })}
                  </span>
                ) : null}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured professionals: the spots go to the plans that pay the most,
          Business first and then Professional. The section is absent when no
          paying professional covers the chosen city. */}
      {featured.length > 0 ? (
        <section id="featured" className="mx-auto w-full max-w-[1280px] scroll-mt-20 px-4 pb-6 sm:px-6 lg:pb-8">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h2 className="font-display text-xl font-semibold sm:text-[22px]">
              {chosenCity ? t("home.featuredTitleIn", { city: chosenCity }) : t("home.featuredTitle")}
            </h2>
            <p className="text-[12.5px] text-muted-foreground">{t("home.featuredNote")}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((pro) => (
              <FeaturedProCard key={pro.id} pro={pro} locale={locale} />
            ))}
          </div>
        </section>
      ) : null}

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-border bg-card py-14 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          <h2 className="mb-2 font-display text-[28px] font-semibold sm:text-[32px]">{t("home.howTitle")}</h2>
          <p className="mb-10 text-base text-muted-foreground">{t("home.howText")}</p>
          <ol className="grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative">
                {index < STEPS.length - 1 ? (
                  <span aria-hidden="true" className="absolute left-14 right-[-20px] top-5 hidden h-px bg-border md:block" />
                ) : null}
                <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-primary font-display text-base font-semibold text-primary-foreground">
                  {index + 1}
                </span>
                <h3 className="mb-2 font-display text-lg font-semibold">{t(step.title)}</h3>
                <p className="max-w-[360px] text-[15px] leading-relaxed text-muted-foreground">{t(step.text)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Why FixIt */}
      <section className="mx-auto grid w-full max-w-[1280px] items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-16 lg:py-20">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/assets/cac346852d56c22dda280cbbb86392d83ec74ab6dbea19d462325fc89f7458a9.jpg"
          alt={t("home.plumberAlt")}
          width={1920}
          height={2560}
          loading="lazy"
          className="aspect-[4/3] w-full rounded-xl object-cover object-[center_60%] lg:aspect-[4/5]"
        />
        <div>
          <h2 className="mb-2 font-display text-[28px] font-semibold sm:text-[32px]">{t("home.proofTitle")}</h2>
          <p className="mb-8 max-w-[560px] text-base leading-relaxed text-muted-foreground">
            {t("home.proofText")}
          </p>
          <div className="grid gap-x-8 gap-y-7 sm:grid-cols-2">
            {PROMISES.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mb-1.5 font-display text-base font-semibold">{t(title)}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{t(text)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Local pros. When every professional in the city already has a featured
          spot above, there is nothing left to list here, and the "we're adding
          professionals" message would be wrong, so the section is left out. */}
      {!configured || pros.length > 0 || featured.length === 0 ? (
      <section className="border-t border-border bg-card py-14 lg:py-20">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
          {!configured ? (
            <p className="rounded-lg border border-border bg-background p-6 text-sm text-muted-foreground">
              {t("home.noBackend")}
            </p>
          ) : pros.length > 0 ? (
            <>
              <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-[28px] font-semibold sm:text-[32px]">
                  {featured.length > 0
                    ? chosenCity ? t("home.moreProsIn", { city: chosenCity }) : t("home.moreProsNear")
                    : chosenCity ? t("home.prosIn", { city: chosenCity }) : t("home.prosNear")}
                </h2>
                <Link href={browseHref} className="text-sm font-bold text-primary hover:underline">
                  {t("home.seeMore")}
                </Link>
              </div>
              {/* A fixed grid, so a lone last card keeps the size of the others
                  instead of stretching across the row. */}
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {pros.map((p) => (
                  <ProCard key={p.id} pro={p} locale={locale} />
                ))}
              </div>
            </>
          ) : (
            <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
              <div>
                <h2 className="mb-2 font-display text-[28px] font-semibold sm:text-[32px]">
                  {chosenCity ? t("home.addingIn", { city: chosenCity }) : t("home.adding")}
                </h2>
                <p className="max-w-[620px] text-base leading-relaxed text-muted-foreground">
                  {t("home.addingText")}
                </p>
                {cities.length > 1 ? (
                  <div className="mt-5 flex flex-wrap gap-2">
                    {cities.map((city) => (
                      <Link
                        key={city.label}
                        href={"/?city=" + encodeURIComponent(city.label)}
                        aria-current={city.label === chosenCity ? "true" : undefined}
                        className={
                          "rounded-full border px-3.5 py-2 text-[13px] font-bold transition " +
                          (city.label === chosenCity
                            ? "border-primary bg-primary/10 text-primary"
                            : "border-border text-foreground/80 hover:border-primary hover:text-primary")
                        }
                      >
                        {city.label}
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
              <Link
                href={chosenCity ? "/request?city=" + encodeURIComponent(chosenCity) : "/request"}
                className="inline-flex h-12 items-center justify-center gap-2 justify-self-start whitespace-nowrap rounded-md bg-primary px-7 font-display text-[15px] font-semibold text-primary-foreground hover:bg-primary/90"
              >
                {t("home.postJob")} <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      </section>
      ) : null}

      {/* For professionals */}
      <section className="bg-secondary py-14 lg:py-20">
        <div className="mx-auto grid max-w-[1280px] items-center gap-10 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-16">
          <div>
            <h2 className="mb-3 font-display text-[28px] font-semibold text-white sm:text-[32px]">
              {t("home.proTitle")}
            </h2>
            <p className="mb-6 max-w-[620px] text-base leading-relaxed text-[#C7D4E5]">
              {t("home.proText")}
            </p>
            <ul className="grid gap-3">
              {PRO_BENEFITS.map((benefit) => (
                <li key={benefit} className="flex items-start gap-2.5 text-[15px] font-semibold text-white">
                  <Check className="mt-0.5 h-[18px] w-[18px] flex-none text-[#F59A3D]" aria-hidden="true" />
                  {t(benefit)}
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
            <Link
              href="/for-businesses"
              className="inline-flex h-[52px] items-center justify-center gap-2 whitespace-nowrap rounded-md bg-accent px-8 font-display text-base font-semibold text-accent-foreground hover:bg-accent/90"
            >
              {t("home.listBusiness")} <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </Link>
            <Link
              href="/pro/dashboard"
              className="inline-flex h-[52px] items-center justify-center whitespace-nowrap rounded-md border border-white/30 px-8 font-display text-base font-semibold text-white hover:bg-white/10"
            >
              {t("home.proSignIn")}
            </Link>
          </div>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
