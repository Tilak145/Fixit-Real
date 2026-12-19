import Link from "next/link";
import { ProCard } from "@/components/fixit/pro-card";
import type { ProSummary } from "@/lib/fixit";
import type { AvailabilityFilter } from "@/lib/fixit-live-availability";
import { translate } from "@/lib/i18n/translate";
import type { MessageKey } from "@/lib/i18n/messages/en";
import type { Locale } from "@/lib/i18n/locales";

const FILTERS: Array<{ key: AvailabilityFilter; label: MessageKey; help: MessageKey }> = [
  { key: "any", label: "results.all", help: "results.allHelp" },
  { key: "today", label: "results.today", help: "results.todayHelp" },
  { key: "tomorrow", label: "results.tomorrow", help: "results.tomorrowHelp" },
  { key: "emergency", label: "results.emergency", help: "results.emergencyHelp" },
];

/** A link back to this list with a different filter or page. */
function listHref(basePath: string, city: string | null, filter: AvailabilityFilter, page: number): string {
  const params = new URLSearchParams();
  if (city) params.set("city", city);
  if (filter !== "any") params.set("when", filter);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/**
 * The list a homeowner actually shops from. The professionals arrive already
 * ranked (who can help soonest, then paid placement, then rating) and already
 * cut to the pages the visitor has opened. The filters and "Show more" are
 * plain links, so the whole list is ranked on the server and every professional
 * can be reached however many there are.
 */
export function ProResults({
  pros,
  counts,
  total,
  filter,
  page,
  hasMore,
  basePath,
  city,
  locale = "en",
}: {
  pros: ProSummary[];
  counts: Record<AvailabilityFilter, number>;
  total: number;
  filter: AvailabilityFilter;
  page: number;
  hasMore: boolean;
  basePath: string;
  city: string | null;
  locale?: Locale;
}) {
  const now = new Date();
  const t = (key: MessageKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
  return (
    <div>
      <div className="mb-6 flex flex-wrap gap-2" role="group" aria-label={t("results.filterAria")}>
        {FILTERS.map((option) => {
          const active = filter === option.key;
          return (
            <Link
              key={option.key}
              href={listHref(basePath, city, option.key, 1)}
              scroll={false}
              aria-current={active ? "true" : undefined}
              title={t(option.help)}
              className={
                "rounded-full border px-4 py-2 text-[13px] font-bold transition-colors " +
                (active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-foreground/70 hover:border-primary")
              }
            >
              {t(option.label)}
              <span className={"ml-1.5 tabular-nums " + (active ? "opacity-80" : "text-muted-foreground")}>
                {counts[option.key]}
              </span>
            </Link>
          );
        })}
      </div>

      {pros.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <h2 className="mb-2 font-display text-xl font-semibold">
            {filter === "emergency" ? t("results.noEmergencyTitle") : t("results.noMatchTitle")}
          </h2>
          <p className="mx-auto max-w-[520px] text-sm leading-relaxed text-muted-foreground">
            {filter === "emergency" ? t("results.noEmergencyText") : t("results.noMatchText")}
          </p>
          <Link
            href={listHref(basePath, city, "any", 1)}
            className="mt-5 inline-block rounded-md border border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground/80 hover:border-primary"
          >
            {t("results.showAll")}
          </Link>
        </div>
      ) : (
        <>
          {/* A fixed grid: every card is the same size, and a lone last card does
              not stretch across the row. */}
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {pros.map((pro) => (
              <ProCard key={pro.id} pro={pro} now={now} locale={locale} />
            ))}
          </div>
          <div className="mt-8 flex flex-col items-center gap-3">
            <p className="text-[13px] text-muted-foreground">
              {t("results.showing", { n: pros.length, total })}
            </p>
            {hasMore ? (
              <Link
                href={listHref(basePath, city, filter, page + 1)}
                scroll={false}
                rel="nofollow"
                className="rounded-md border border-primary px-6 py-3 text-sm font-bold text-primary hover:bg-primary/5"
              >
                {t("results.showMore")}
              </Link>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
