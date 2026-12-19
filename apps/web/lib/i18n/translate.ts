import { DEFAULT_LOCALE, type Locale } from "./locales";
import { en, type MessageKey } from "./messages/en";
import { es } from "./messages/es";
import { esJobs } from "./messages/es-jobs";

export type Messages = Record<MessageKey, string>;
export type Vars = Record<string, string | number>;

const ALL: Record<Locale, Partial<Messages>> = { en, es: { ...es, ...esJobs } as Partial<Messages> };

export function messagesFor(locale: Locale): Partial<Messages> {
  return ALL[locale] ?? ALL[DEFAULT_LOCALE];
}

/** Look a message up in a language, fill in {placeholders}, and fall back to English. */
export function translate(locale: Locale, key: MessageKey, vars?: Vars): string {
  const raw = ALL[locale]?.[key] ?? en[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

/** Like translate, for a key made at run time (a service's name, say) that may not exist. */
export function translateOr(locale: Locale, key: string, fallback: string): string {
  const found = (ALL[locale] as Record<string, string> | undefined)?.[key];
  return found ?? fallback;
}

export type Translator = (key: MessageKey, vars?: Vars) => string;
export type TranslatorOr = (key: string, fallback: string) => string;
