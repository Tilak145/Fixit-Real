import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader, SiteFooter } from "@/components/fixit/site-chrome";
import { ProResults } from "@/components/fixit/pro-results";
import { ServiceWaitlist } from "@/components/fixit/service-waitlist";
import { listCategories, searchPros, getCategory, resolveVisitorCity } from "@/lib/fixit-server";
import { parseFilter, parsePage } from "@/lib/pro-ranking";
import { serviceDescription, serviceTitle } from "@/lib/page-titles";
import { SERVICE_CONTENT, SERVICE_CONTENT_ES } from "@/lib/service-content";
import { getT } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

// The page and its browser-tab title need the same row; read it once.
const loadCategory = cache(getCategory);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const category = await loadCategory(slug);
  if (!category) return { title: "Service not found — FixIt" };
  return {
    title: serviceTitle(slug, category.name),
    description: serviceDescription(slug, category.name),
  };
}

export default async function ServiceCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ city?: string; when?: string; page?: string }>;
}) {
  const { slug } = await params;
  const category = await loadCategory(slug);
  if (!category) notFound();

  // Only professionals who serve the visitor's city are listed: someone
  // shopping in Hudson must not be shown businesses that only work in Akron.
  const query = await searchParams;
  const { chosenCity } = await resolveVisitorCity(query.city);
  const filter = parseFilter(query.when);
  const page = parsePage(query.page);
  const [result, categories] = await Promise.all([
    searchPros({ categorySlug: slug, ...(chosenCity ? { city: chosenCity } : {}) }, { page, when: filter }),
    listCategories(),
  ]);
  const cityQuery = chosenCity ? `?city=${encodeURIComponent(chosenCity)}` : "";
  const { locale, t, tOr } = await getT();
  // The words of the page in the visitor's language; English is the original.
  const extra = locale === "es" && SERVICE_CONTENT_ES[slug] ? { ...SERVICE_CONTENT[slug], ...SERVICE_CONTENT_ES[slug] } : SERVICE_CONTENT[slug];
  const nameOf = (slug: string, fallback: string) => tOr(`svc.${slug}`, fallback);
  const name = nameOf(category.slug, category.name);
  const nameLower = name.toLowerCase();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader city={chosenCity} />
      <section className="bg-secondary px-6 py-12 text-white">
        <div className="mx-auto max-w-[1280px]">
          <h1 className="mb-2 font-display text-4xl font-bold">
            {extra
              ? t("service.headingIn", { heading: extra.heading, city: chosenCity ?? t("service.defaultCity") })
              : chosenCity ? t("service.titleIn", { name, city: chosenCity }) : t("service.title", { name })}
          </h1>
          <p className="text-[#DCE6F2]">
            {/* Never say pros are ready on a page that has none. */}
            {result.matched === 0
              ? t("service.noProsIntro")
              : chosenCity ? t("service.trustedIn", { name: nameLower, city: chosenCity }) : t("service.trustedNear", { name: nameLower })}
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-12">
        <div className="mb-8 flex flex-wrap gap-2">
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={`/services/${c.slug}${cityQuery}`}
              className={`rounded-full border px-4 py-2 text-[13px] font-bold ${
                c.slug === slug
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground/70 hover:border-primary"
              }`}
            >
              {nameOf(c.slug, c.name)}
            </Link>
          ))}
        </div>

        {result.matched === 0 ? (
          <div className="rounded-xl border border-border bg-card p-8 sm:p-10">
            <div className="mx-auto max-w-[720px] text-center">
              <span className="mb-4 inline-flex rounded-full bg-[#FFF7EC] px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-[#B26A00]">
                {t("service.signingUp")}
              </span>
              <h2 className="mb-2 font-display text-2xl font-semibold">
                {t("service.noneTitle", { name: nameLower, where: chosenCity ?? t("service.thisArea") })}
              </h2>
              <p className="mx-auto mb-6 max-w-[560px] text-sm leading-relaxed text-muted-foreground">
                {t("service.noneText", { name: nameLower })}
              </p>
            </div>
            <ServiceWaitlist slug={category.slug} name={name} />
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href={`/request?service=${category.slug}${chosenCity ? `&city=${encodeURIComponent(chosenCity)}` : ""}`}
                className="rounded-md bg-accent px-6 py-3 text-sm font-bold text-accent-foreground hover:bg-accent/90"
              >
                {t("service.postNow")}
              </Link>
              <Link
                href="/#services"
                className="rounded-md border border-border bg-card px-6 py-3 text-sm font-bold text-foreground/80 hover:border-primary"
              >
                {t("service.browse")}
              </Link>
            </div>
          </div>
        ) : (
          <ProResults
            pros={result.pros}
            counts={result.counts}
            total={result.total}
            filter={filter}
            page={page}
            hasMore={result.hasMore}
            basePath={`/services/${slug}`}
            city={chosenCity}
            locale={locale}
          />
        )}

        {extra ? (
          <div className="mt-12 grid gap-10">
            <div>
              <h2 className="mb-4 font-display text-2xl font-semibold">{extra.jobsTitle}</h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {extra.jobs.map((job) => (
                  <li key={job.name} className="rounded-xl border border-border bg-card p-4">
                    <h3 className="mb-1 text-[15px] font-bold">{job.name}</h3>
                    <p className="text-sm leading-relaxed text-muted-foreground">{job.detail}</p>
                  </li>
                ))}
              </ul>
              <Link
                href={`/request?service=${category.slug}${chosenCity ? `&city=${encodeURIComponent(chosenCity)}` : ""}`}
                className="mt-5 inline-flex rounded-md bg-accent px-6 py-3 text-sm font-bold text-accent-foreground hover:bg-accent/90"
              >
                {t("service.describe")}
              </Link>
            </div>
            <div className="max-w-[760px]">
              <h2 className="mb-4 font-display text-2xl font-semibold">{t("service.faq")}</h2>
              {extra.tips.map((tip) => (
                <div key={tip.question} className="mb-4">
                  <h3 className="mb-1 text-[15px] font-bold">{tip.question}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{tip.answer}</p>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
      <SiteFooter />
    </div>
  );
}
