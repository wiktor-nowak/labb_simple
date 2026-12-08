/*
 * Email to the studio about a new Pending Booking: when, who, what they
 * need, with links to manage it.
 */

import { formatRange } from "../lib/bookingSelection";
import type { Rezerwacja } from "../lib/rezerwacja";
import { DOSTARCZAMY_OPTIONS } from "../lib/wynajem";
import {
  MANAGE_BOOKING_URL,
  button,
  detailTable,
  emailLayout,
  escapeHtml,
  eyebrow,
  heading,
  link,
  multiline,
  telHref,
  termBlock,
  yesNo,
} from "./base";

/** Labels of the extra services the visitor chose. */
export function chosenExtras(data: Pick<Rezerwacja, "dostarczamy">) {
  return DOSTARCZAMY_OPTIONS.filter((o) =>
    data.dostarczamy.includes(o.value),
  ).map((o) => o.label);
}

/** Lines of text as escaped HTML, one per line, or "—" if there are none. */
export function linesHtml(lines: string[]) {
  return lines.length ? lines.map(escapeHtml).join("<br>") : "—";
}

export function studioBookingHtml(
  data: Rezerwacja,
  eventLink?: string,
  manageUrl = MANAGE_BOOKING_URL,
) {
  const term = formatRange(data.range);
  const safeLink = eventLink?.startsWith("https://") ? eventLink : undefined;

  return emailLayout({
    title: `Nowa rezerwacja: ${data.imie}`,
    preheader: `${data.imie}, ${term}. Oczekuje na zatwierdzenie.`,
    contentHtml: [
      eyebrow("Nowa rezerwacja · oczekuje"),
      heading(data.imie),
      termBlock("Termin", term),
      button(manageUrl, "Zarządzaj rezerwacją"),
      detailTable([
        { label: "Imię", valueHtml: escapeHtml(data.imie) },
        {
          label: "E-mail",
          valueHtml: link(`mailto:${data.email}`, data.email),
        },
        {
          label: "Telefon",
          valueHtml: link(telHref(data.telefon), data.telefon),
        },
        { label: "Kontakt telefoniczny", valueHtml: yesNo(data.zgodaTelefon) },
        { label: "Czego potrzebuje", valueHtml: escapeHtml(data.potrzeba) },
        { label: "Co dostarczamy", valueHtml: linesHtml(chosenExtras(data)) },
        {
          label: "Wiadomość",
          valueHtml: data.wiadomosc ? multiline(data.wiadomosc) : "—",
        },
      ]),
      safeLink ? button(safeLink, "Otwórz w kalendarzu", "secondary") : "",
    ].join("\n"),
  });
}
