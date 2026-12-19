/**
 * The languages FixIt can be shown in. English is the original and the fallback:
 * a word that has no translation yet is shown in English, never left blank.
 */
export const LOCALES = [
  { code: "en", label: "English" },
  { code: "es", label: "Español" },
] as const;

export type Locale = (typeof LOCALES)[number]["code"];

export const DEFAULT_LOCALE: Locale = "en";

/** The cookie that remembers a visitor's choice. */
export const LOCALE_COOKIE = "fixit-lang";

export function isLocale(value: string | null | undefined): value is Locale {
  return LOCALES.some((entry) => entry.code === value);
}
