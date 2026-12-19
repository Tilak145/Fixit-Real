import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./locales";
import { translate, translateOr, type Translator, type TranslatorOr } from "./translate";

/** The language the visitor chose, read on the server from their cookie. */
export async function getLocale(): Promise<Locale> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

/** For server pages: the language and a function that translates into it. */
export async function getT(): Promise<{ locale: Locale; t: Translator; tOr: TranslatorOr }> {
  const locale = await getLocale();
  return {
    locale,
    t: (key, vars) => translate(locale, key, vars),
    tOr: (key, fallback) => translateOr(locale, key, fallback),
  };
}
