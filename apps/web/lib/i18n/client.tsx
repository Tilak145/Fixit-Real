"use client";

import { createContext, useCallback, useContext, useMemo, type PropsWithChildren } from "react";
import { useRouter } from "next/navigation";
import { Globe } from "lucide-react";
import { DEFAULT_LOCALE, LOCALES, LOCALE_COOKIE, type Locale } from "./locales";
import { translate, translateOr, type Translator, type TranslatorOr } from "./translate";

interface I18n {
  locale: Locale;
  t: Translator;
  tOr: TranslatorOr;
}

const Context = createContext<I18n>({
  locale: DEFAULT_LOCALE,
  t: (key, vars) => translate(DEFAULT_LOCALE, key, vars),
  tOr: (key, fallback) => translateOr(DEFAULT_LOCALE, key, fallback),
});

/** Gives every client component the visitor's language. The server decides it from the cookie. */
export function I18nProvider({ locale, children }: PropsWithChildren<{ locale: Locale }>) {
  const value = useMemo<I18n>(
    () => ({
      locale,
      t: (key, vars) => translate(locale, key, vars),
      tOr: (key, fallback) => translateOr(locale, key, fallback),
    }),
    [locale],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useT(): I18n {
  return useContext(Context);
}

/** The language menu. Choosing a language saves it for a year and reloads the page in it. */
export function LanguageSwitcher({ className = "", dark = false }: { className?: string; dark?: boolean }) {
  const { locale, t } = useT();
  const router = useRouter();
  const choose = useCallback(
    (code: string) => {
      document.cookie = `${LOCALE_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
      router.refresh();
    },
    [router],
  );
  return (
    <label className={`relative inline-flex items-center ${className}`}>
      <Globe
        className={`pointer-events-none absolute left-2.5 h-4 w-4 ${dark ? "text-[#9FB0C4]" : "text-muted-foreground"}`}
        aria-hidden="true"
      />
      <span className="sr-only">{t("lang.label")}</span>
      <select
        aria-label={t("lang.label")}
        value={locale}
        onChange={(event) => choose(event.target.value)}
        className={
          dark
            ? "h-9 appearance-none rounded-md border border-white/20 bg-transparent pl-8 pr-3 text-sm font-semibold text-white outline-none focus:ring-2"
            : "h-9 appearance-none rounded-md border border-border bg-card pl-8 pr-3 text-sm font-semibold text-foreground/80 outline-none ring-ring hover:border-primary focus:ring-2"
        }
      >
        {LOCALES.map((entry) => (
          <option key={entry.code} value={entry.code} className="text-black">
            {entry.label}
          </option>
        ))}
      </select>
    </label>
  );
}
