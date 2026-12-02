"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ComingSoonCities } from "@/components/fixit/city-select";
import { clickedScrollbar, useBodyScrollLock } from "@/components/fixit/use-scroll-lock";
import { ArrowRight, ChevronDown, MapPin, Search } from "lucide-react";
import { QuoteRequestForm } from "@/components/fixit/request-quote";
import { guessService } from "@/lib/job-keywords";

/**
 * The home page's search, which opens the full request form in place.
 *
 * "Find a Professional" used to send the visitor to /request and lose the page
 * they were reading. Now the same form opens as a panel for that job and city
 * or service, so posting a job happens without leaving the home page. The
 * address bar is not touched; the full page at /request still exists for links.
 */
export function HeroSearch({
  cities,
  chosenCity,
}: {
  cities: Array<{ label: string }>;
  chosenCity: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState("");
  const [city, setCity] = useState(chosenCity ?? cities[0]?.label ?? "");
  const [service, setService] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const firstField = useRef<HTMLInputElement>(null);

  // While the window is open the page behind stays put, and keyboard scrolling
  // (space, Page Down, the arrows) goes to the window instead of the page.
  useBodyScrollLock(open);
  useEffect(() => {
    if (open) overlayRef.current?.focus({ preventScroll: true });
  }, [open]);
  // When the questions popup closes, keyboard focus falls back to the page, and
  // the page behind is locked, so Page Down and the space bar would do nothing.
  // While nothing is focused, those keys scroll the window instead.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      const overlay = overlayRef.current;
      if (!overlay || document.querySelector("[data-testid=job-questions-dialog]")) return;
      if (event.target !== document.body && event.target !== overlay) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const page = overlay.clientHeight * 0.9;
      let top: number | null = null;
      if (event.key === "PageDown" || (event.key === " " && !event.shiftKey)) top = overlay.scrollTop + page;
      else if (event.key === "PageUp" || (event.key === " " && event.shiftKey)) top = overlay.scrollTop - page;
      else if (event.key === "ArrowDown") top = overlay.scrollTop + 48;
      else if (event.key === "ArrowUp") top = overlay.scrollTop - 48;
      else if (event.key === "Home") top = 0;
      else if (event.key === "End") top = overlay.scrollHeight;
      if (top === null) return;
      event.preventDefault();
      overlay.scrollTo({ top });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // The form only reads these once, when it opens. A stable function keeps it
  // from re-initialising on every keystroke behind the panel.
  const fromLink = useCallback(
    (key: string) => {
      if (key === "job") return job;
      if (key === "city") return city;
      if (key === "service") return service;
      return null;
    },
    [job, city, service],
  );

  function close() {
    setOpen(false);
    window.setTimeout(() => firstField.current?.focus(), 0);
  }

  return (
    <>
      <form
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          // What they typed picks the service, and the form then asks the quick
          // questions for it (what kind of cleaning, how big, and so on).
          setService(guessService(job));
          setOpen(true);
        }}
      >
        <div>
          <label htmlFor="hero-job" className="mb-1.5 block text-[13px] font-bold text-foreground/80">
            What do you need help with?
          </label>
          <div className="relative">
            <Search className="absolute left-3.5 top-[13px] h-[18px] w-[18px] text-muted-foreground" aria-hidden="true" />
            <input
              ref={firstField}
              id="hero-job"
              name="job"
              type="text"
              value={job}
              onChange={(event) => setJob(event.target.value)}
              placeholder="Leaky faucet, stuck garage door…"
              className="h-11 w-full rounded-md border border-border bg-input px-3.5 pl-10 text-[15px] outline-none ring-ring focus:ring-2"
            />
          </div>
        </div>
        <div>
          <label htmlFor="hero-loc" className="mb-1.5 block text-[13px] font-bold text-foreground/80">
            Where is the job?
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3.5 top-[13px] h-[18px] w-[18px] text-accent" aria-hidden="true" />
            {cities.length > 0 ? (
              <>
                <select
                  id="hero-loc"
                  name="city"
                  value={city}
                  onChange={(event) => setCity(event.target.value)}
                  className="h-11 w-full appearance-none rounded-md border border-border bg-input px-3.5 pl-10 pr-10 text-[15px] outline-none ring-ring focus:ring-2"
                >
                  {cities.map((entry) => (
                    <option key={entry.label} value={entry.label}>
                      {entry.label}
                    </option>
                  ))}
                  <ComingSoonCities />
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-3.5 h-4 w-4 text-muted-foreground" aria-hidden="true" />
              </>
            ) : (
              <input
                id="hero-loc"
                name="city"
                type="text"
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Your city"
                className="h-11 w-full rounded-md border border-border bg-input px-3.5 pl-10 text-[15px] outline-none ring-ring focus:ring-2"
              />
            )}
          </div>
          {cities.length > 0 ? (
            <p className="mt-1.5 text-[12px] text-muted-foreground">
              Now serving {servedPlaces(cities.map((entry) => entry.label))}. More cities coming soon.
            </p>
          ) : null}
        </div>
        <button
          type="submit"
          className="flex h-[46px] w-full items-center justify-center gap-2.5 rounded-md bg-accent font-display text-base font-semibold text-accent-foreground hover:bg-accent/90"
        >
          Get Free Quotes <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </form>

      {open ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Request a free quote"
          ref={overlayRef}
          tabIndex={-1}
          className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto overscroll-contain bg-black/55 p-4 outline-none sm:p-8"
          onMouseDown={(event) => {
            // Grabbing the window's own scrollbar is not a click on the background.
            if (clickedScrollbar(event)) return;
            if (!boxRef.current?.contains(event.target as Node)) close();
          }}
        >
          <div ref={boxRef} className="relative w-full max-w-[640px] rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <button
              type="button"
              onClick={close}
              className="mb-3 text-[13px] font-bold text-muted-foreground hover:text-primary"
            >
              ← Back to the page
            </button>
            <QuoteRequestForm
              key={open ? job + "|" + city + "|" + (service ?? "") : "closed"}
              initial={{ fromLink, onDone: close, surface: "window" }}
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

/** "Akron and Kent" when every place is in one state; "Akron, OH and Dallas, TX" when they are not. */
function servedPlaces(labels: string[]): string {
  const states = new Set(labels.map((label) => label.split(",").pop()?.trim() ?? ""));
  const names = states.size === 1 ? labels.map((label) => label.replace(/,\s*[A-Za-z]{2}$/u, "")) : labels;
  return names.length > 2 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names.join(" and ");
}
