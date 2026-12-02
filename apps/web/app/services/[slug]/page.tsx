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
import { SERVICE_CONTENT } from "@/lib/service-content";
import { placeName, placesPhrase } from "@/lib/markets";

export const dynamic = "force-dynamic";

// The page and its browser-tab title need the same row; read it once.
const loadCategory = cache(getCategory);

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ city?: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const category = await loadCategory(slug);
  if (!category) return { title: "Service not found — FixIt" };
  // The words people search with, in the city and state they are shopping in.
  const { city } = await searchParams;
  const { cities, chosenCity } = await resolveVisitorCity(city);
  return {
    title: serviceTitle(slug, category.name, placeName(chosenCity)),
    description: serviceDescription(slug, category.name, placesPhrase(chosenCity, cities.map((entry) => entry.label))),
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
  const extra = SERVICE_CONTENT[slug];

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <SiteHeader city={chosenCity} />
      <section className="bg-secondary px-6 py-12 text-white">
        <div className="mx-auto max-w-[1280px]">
          <h1 className="mb-2 font-display text-4xl font-bold">
            {extra ? `${extra.heading} in ${chosenCity ?? "your area"}` : `${category.name} Services${chosenCity ? ` in ${chosenCity}` : ""}`}
          </h1>
          <p className="text-[#DCE6F2]">
            {/* Never say pros are ready on a page that has none. */}
            {result.matched === 0
              ? "Describe the problem once. We are still signing up local pros for this."
              : `Trusted ${category.name.toLowerCase()} professionals ${chosenCity ? `who serve ${chosenCity}` : "near you"}, ready to quote your job.`}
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
              {c.name}
            </Link>
          ))}
        </div>

        {result.matched === 0 ? (
          <div className="rounded-xl border border-border bg-card p-8 sm:p-10">
            <div className="mx-auto max-w-[720px] text-center">
              <span className="mb-4 inline-flex rounded-full bg-[#FFF7EC] px-3 py-1 text-[12px] font-bold uppercase tracking-wide text-[#B26A00]">
                We are signing up pros here
              </span>
              <h2 className="mb-2 font-display text-2xl font-semibold">
                No {category.name.toLowerCase()} professional serves {chosenCity ?? "this area"} yet
              </h2>
              <p className="mx-auto mb-6 max-w-[560px] text-sm leading-relaxed text-muted-foreground">
                FixIt only lists a business after someone has checked the business details, so there is nobody to
                send this to today. Leave your email and we will tell you when there is. If you need it done now,
                post the job anyway: it stays open and reaches the first {category.name.toLowerCase()} professional who joins.
              </p>
            </div>
            <ServiceWaitlist slug={category.slug} name={category.name} />
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href={`/request?service=${category.slug}${chosenCity ? `&city=${encodeURIComponent(chosenCity)}` : ""}`}
                className="rounded-md bg-accent px-6 py-3 text-sm font-bold text-accent-foreground hover:bg-accent/90"
              >
                Post the job now
              </Link>
              <Link
                href="/#services"
                className="rounded-md border border-border bg-card px-6 py-3 text-sm font-bold text-foreground/80 hover:border-primary"
              >
                Browse other services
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
                Describe your problem
              </Link>
            </div>
            <div className="max-w-[760px]">
              <h2 className="mb-4 font-display text-2xl font-semibold">Common questions</h2>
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
