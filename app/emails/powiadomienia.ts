/*
 * Emails about what happens to a booking after it was made: approved,
 * rejected, cancelled (by the studio or the client), moved to another time.
 * All share one layout: a heading, a few sentences, the time, buttons.
 */

import type { Interval } from "../lib/availability";
import { clientDeadline, type BookingRecord } from "../lib/bookingEvent";
import { formatDay, formatRange } from "../lib/bookingSelection";
import { STUDIO_WEBSITE } from "../lib/contact";
import type { Mail } from "../lib/rezerwacja";
import {
  button,
  detailTable,
  emailLayout,
  escapeHtml,
  eyebrow,
  heading,
  link,
  paragraph,
  telHref,
  termBlock,
} from "./base";

const CALENDAR_URL = `${STUDIO_WEBSITE}/kalendarz`;
const DIRECTIONS_URL = `${STUDIO_WEBSITE}/jak-dotrzec`;

type Button = {
  href: string;
  label: string;
  variant?: "primary" | "secondary";
};

type Notice = {
  subject: string;
  eyebrow: string;
  heading: string;
  /** Plain sentences, before the time. */
  intro: string[];
  term: { label: string; range: Interval };
  /** Label–value rows after the time, as plain text. */
  rows?: { label: string; value: string; html?: string }[];
  buttons?: Button[];
  /** Plain sentences at the end. */
  outro?: string[];
  /** Emails to the client end with the team's signature. */
  signed?: boolean;
};

function noticeMail(n: Notice): Mail {
  const term = formatRange(n.term.range);
  const html = emailLayout({
    title: n.subject,
    preheader: [n.intro[0], term].join(" "),
    contentHtml: [
      eyebrow(n.eyebrow),
      heading(n.heading),
      ...n.intro.map((p) => paragraph(escapeHtml(p))),
      termBlock(n.term.label, term),
      n.rows?.length
        ? detailTable(
            n.rows.map((r) => ({
              label: r.label,
              valueHtml: r.html ?? escapeHtml(r.value),
            })),
          )
        : "",
      ...(n.buttons ?? []).map((b) => button(b.href, b.label, b.variant)),
      ...(n.outro ?? []).map((p) => paragraph(escapeHtml(p))),
      n.signed ? paragraph("Do zobaczenia w studiu,<br>Zespół LABB") : "",
    ].join("\n"),
  });

  const text = [
    n.heading,
    "",
    ...n.intro,
    "",
    `${n.term.label}: ${term}`,
    ...(n.rows ?? []).map((r) => `${r.label}: ${r.value}`),
    "",
    ...(n.buttons ?? []).map((b) => `${b.label}: ${b.href}`),
    ...(n.outro?.length ? ["", ...n.outro] : []),
    ...(n.signed ? ["", "Do zobaczenia w studiu,", "Zespół LABB"] : []),
  ].join("\n");

  return { subject: n.subject, text, html };
}

/** The client's contact details, for emails to the studio. */
function contactRows(b: BookingRecord) {
  return [
    { label: "Imię", value: b.imie },
    {
      label: "E-mail",
      value: b.email,
      html: link(`mailto:${b.email}`, b.email),
    },
    ...(b.telefon
      ? [
          {
            label: "Telefon",
            value: b.telefon,
            html: link(telHref(b.telefon), b.telefon),
          },
        ]
      : []),
  ];
}

export function approvedClientMail(b: BookingRecord, manageUrl: string) {
  const deadline = formatDay(clientDeadline(b.range));
  return noticeMail({
    subject: "LABB Studio: rezerwacja potwierdzona",
    eyebrow: "Rezerwacja potwierdzona",
    heading: `${b.imie}, do zobaczenia!`,
    intro: ["Zatwierdziliśmy Twoją rezerwację studia LABB."],
    term: { label: "Termin", range: b.range },
    buttons: [
      { href: manageUrl, label: "Zarządzaj swoją rezerwacją" },
      {
        href: DIRECTIONS_URL,
        label: "Jak do nas dotrzeć",
        variant: "secondary",
      },
    ],
    outro: [
      `Odwołać rezerwację albo zmienić jej termin możesz do ${deadline}. Później zadzwoń do nas.`,
    ],
    signed: true,
  });
}

export function rejectedClientMail(b: BookingRecord) {
  return noticeMail({
    subject: "LABB Studio: nie możemy przyjąć rezerwacji",
    eyebrow: "Rezerwacja",
    heading: `${b.imie}, ten termin jest niedostępny`,
    intro: [
      "Niestety nie możemy przyjąć Twojej rezerwacji w tym terminie.",
      "Wybierz inny wolny termin w kalendarzu albo odpowiedz na tę wiadomość, a pomożemy coś dopasować.",
    ],
    term: { label: "Termin", range: b.range },
    buttons: [{ href: CALENDAR_URL, label: "Wybierz inny termin" }],
    signed: true,
  });
}

export function cancelledByStudioMail(b: BookingRecord) {
  return noticeMail({
    subject: "LABB Studio: rezerwacja odwołana",
    eyebrow: "Rezerwacja odwołana",
    heading: `${b.imie}, musimy odwołać Twoją rezerwację`,
    intro: [
      "Przepraszamy, ale nie możemy zrealizować Twojej rezerwacji. Jeśli chcesz ustalić inny termin, odpowiedz na tę wiadomość albo wybierz go w kalendarzu.",
    ],
    term: { label: "Odwołany termin", range: b.range },
    buttons: [{ href: CALENDAR_URL, label: "Wybierz inny termin" }],
    signed: true,
  });
}

export function cancelledByClientMail(b: BookingRecord) {
  return noticeMail({
    subject: "LABB Studio: odwołanie rezerwacji",
    eyebrow: "Rezerwacja odwołana",
    heading: `${b.imie}, odwołaliśmy Twoją rezerwację`,
    intro: ["Zgodnie z Twoją prośbą termin został zwolniony."],
    term: { label: "Odwołany termin", range: b.range },
    buttons: [{ href: CALENDAR_URL, label: "Zarezerwuj inny termin" }],
    signed: true,
  });
}

export function cancelledByClientStudioMail(b: BookingRecord) {
  const term = formatRange(b.range);
  return noticeMail({
    subject: `Rezerwacja odwołana przez klienta: ${b.imie}, ${term}`,
    eyebrow: "Odwołanie · termin zwolniony",
    heading: b.imie,
    intro: [
      "Klient odwołał rezerwację. Termin jest już wolny, a wydarzenie zostało usunięte z kalendarza.",
    ],
    term: { label: "Odwołany termin", range: b.range },
    rows: contactRows(b),
  });
}

export function rescheduledClientMail(
  b: BookingRecord,
  previous: Interval,
  manageUrl: string,
) {
  return noticeMail({
    subject: "LABB Studio: zmiana terminu rezerwacji",
    eyebrow: "Zmiana terminu",
    heading: `${b.imie}, przyjęliśmy zmianę terminu`,
    intro: [
      "Nowy termin jest wstępnie zablokowany i czeka na potwierdzenie. Odezwiemy się wkrótce, zwykle w ciągu 24 godzin.",
    ],
    term: { label: "Nowy termin", range: b.range },
    rows: [{ label: "Poprzedni termin", value: formatRange(previous) }],
    buttons: [{ href: manageUrl, label: "Zarządzaj swoją rezerwacją" }],
    signed: true,
  });
}

export function rescheduledByStudioMail(
  b: BookingRecord,
  previous: Interval,
  manageUrl: string,
) {
  return noticeMail({
    subject: "LABB Studio: zmiana terminu rezerwacji",
    eyebrow: "Zmiana terminu",
    heading: `${b.imie}, zmieniliśmy termin Twojej rezerwacji`,
    intro: [
      b.status === "confirmed"
        ? "Nowy termin jest potwierdzony. Jeśli Ci nie odpowiada, odpowiedz na tę wiadomość albo zadzwoń do nas."
        : "Nowy termin czeka na potwierdzenie. Odezwiemy się wkrótce.",
    ],
    term: { label: "Nowy termin", range: b.range },
    rows: [{ label: "Poprzedni termin", value: formatRange(previous) }],
    buttons: [{ href: manageUrl, label: "Zarządzaj swoją rezerwacją" }],
    signed: true,
  });
}

export function rescheduledStudioMail(
  b: BookingRecord,
  previous: Interval,
  manageUrl: string,
  eventLink?: string,
) {
  const safeLink = eventLink?.startsWith("https://") ? eventLink : undefined;
  return noticeMail({
    subject: `Zmiana terminu (oczekuje): ${b.imie}, ${formatRange(b.range)}`,
    eyebrow: "Zmiana terminu · oczekuje",
    heading: b.imie,
    intro: [
      "Klient zmienił termin rezerwacji. Poprzedni termin jest już wolny, a nowy czeka na zatwierdzenie.",
    ],
    term: { label: "Nowy termin", range: b.range },
    rows: [
      { label: "Poprzedni termin", value: formatRange(previous) },
      ...contactRows(b),
    ],
    buttons: [
      { href: manageUrl, label: "Zarządzaj rezerwacją" },
      ...(safeLink
        ? [
            {
              href: safeLink,
              label: "Otwórz w kalendarzu",
              variant: "secondary" as const,
            },
          ]
        : []),
    ],
  });
}
