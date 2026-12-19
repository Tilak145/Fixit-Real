import { questionsFor, type JobAnswers, type JobQuestion } from "@/lib/job-questions";
import type { Locale } from "./locales";
import { translateOr } from "./translate";

/** The question as the customer reads it, in their language. */
export function questionText(locale: Locale, slug: string, question: JobQuestion): string {
  return translateOr(locale, `jq.${slug}.${question.id}`, question.label);
}

/** One answer's words in the customer's language. "Something else" is shared by every service. */
export function optionText(locale: Locale, slug: string, question: JobQuestion, optionId: string, fallback: string): string {
  const specific = translateOr(locale, `jq.${slug}.${question.id}.${optionId}`, "");
  if (specific) return specific;
  if (optionId === "other") return translateOr(locale, "jq.other", fallback);
  return fallback;
}

/**
 * The chosen answers as lines the customer can read in their own language.
 * What professionals receive is always the English text from composeDescription.
 */
export function localizedDetails(locale: Locale, slug: string, answers: JobAnswers): Array<{ label: string; value: string }> {
  const lines: Array<{ label: string; value: string }> = [];
  for (const question of questionsFor(slug)) {
    const ids = answers[question.id];
    if (!ids || ids.length === 0) continue;
    const values = question.options
      .filter((option) => ids.includes(option.id))
      .map((option) => optionText(locale, slug, question, option.id, option.label));
    lines.push({ label: translateOr(locale, `jq.${slug}.${question.id}.short`, question.short), value: values.join(", ") });
  }
  return lines;
}
