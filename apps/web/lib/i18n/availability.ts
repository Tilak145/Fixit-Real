import { ENGLISH_AVAILABILITY_WORDS, type AvailabilityWords } from "@/lib/fixit-live-availability";
import type { Locale } from "./locales";

const SPANISH: AvailabilityWords = {
  availableNow: "Disponible ahora",
  hoursListed: "Horario publicado",
  today: "hoy",
  tomorrow: "mañana",
  weekdays: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  back: (day, time) => `Vuelve ${day === "hoy" || day === "mañana" ? day : "el " + day} a las ${time}`,
  hoursOnRequest: "Horario a consultar",
  notTakingWork: "No acepta trabajos",
};

/** The words a card's availability label is built from, in the visitor's language. */
export function availabilityWordsFor(locale: Locale): AvailabilityWords {
  return locale === "es" ? SPANISH : ENGLISH_AVAILABILITY_WORDS;
}
