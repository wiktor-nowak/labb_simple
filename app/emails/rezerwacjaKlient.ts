/*
 * Email to the visitor confirming that their booking request arrived and
 * that the time waits for the studio's confirmation.
 */

import { formatRange } from "../lib/bookingSelection";
import type { Rezerwacja } from "../lib/rezerwacja";
import {
  MANAGE_BOOKING_URL,
  button,
  detailTable,
  emailLayout,
  eyebrow,
  heading,
  multiline,
  paragraph,
  termBlock,
} from "./base";
import { chosenExtras, linesHtml } from "./rezerwacjaStudio";

export function clientBookingHtml(
  data: Rezerwacja,
  manageUrl = MANAGE_BOOKING_URL,
) {
  const term = formatRange(data.range);

  return emailLayout({
    title: "Otrzymaliśmy zgłoszenie rezerwacji",
    preheader: `${term}. Termin czeka na potwierdzenie studia.`,
    contentHtml: [
      eyebrow("Zgłoszenie rezerwacji"),
      heading(`Dziękujemy, ${data.imie}!`),
      paragraph("Otrzymaliśmy Twoje zgłoszenie rezerwacji studia LABB."),
      termBlock("Wybrany termin", term),
      paragraph(
        "Termin jest wstępnie zablokowany i czeka na potwierdzenie. Odezwiemy się wkrótce, zwykle w ciągu 24 godzin.",
      ),
      button(manageUrl, "Zarządzaj swoją rezerwacją"),
      detailTable([
        {
          label: "Co dostarczamy",
          valueHtml: linesHtml([data.potrzeba, ...chosenExtras(data)]),
        },
        {
          label: "Wiadomość",
          valueHtml: data.wiadomosc ? multiline(data.wiadomosc) : "—",
        },
      ]),
      paragraph(
        "Jeśli chcesz doprecyzować swoje zgłoszenie, odpowiedz na tę wiadomość albo zadzwoń do nas.",
      ),
      paragraph("Do zobaczenia w studiu,<br>Zespół LABB"),
    ].join("\n"),
  });
}
