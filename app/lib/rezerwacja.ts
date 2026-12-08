/*
 * A booking request from the calendar's panel: checking what the visitor
 * sent, the Pending Booking event it becomes, and the emails about it.
 * Pure, so the API route only wires these to Google and the mailer.
 */

import { MANAGE_BOOKING_URL } from "../emails/base";
import { clientBookingHtml } from "../emails/rezerwacjaKlient";
import { studioBookingHtml } from "../emails/rezerwacjaStudio";
import type { Interval } from "./availability";
import { formatRange } from "./bookingSelection";
import {
  DOSTARCZAMY_OPTIONS,
  isValidPhone,
  POTRZEBY_OPTIONS,
  type WynajemPayload,
} from "./wynajem";

/** A request that passed `parseRezerwacja`. */
export type Rezerwacja = Omit<WynajemPayload, "termin"> & { range: Interval };

/** What the form sends; `website` is a honeypot that people leave empty. */
export type RezerwacjaBody = Omit<WynajemPayload, "termin"> & {
  zgodaRegulamin: boolean;
  website: string;
  start: string;
  end: string;
};

const MAX_NAME = 100;
const MAX_EMAIL = 254;
const MAX_MESSAGE = 3000;
/** A plain address only: it goes into the To and Reply-To headers. */
const EMAIL =
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;

const text = (value: unknown) =>
  typeof value === "string" ? value.trim() : "";

/**
 * The request as clean data, or null if anything required is missing or
 * malformed. Whether the time can be booked is checked separately, against
 * the calendar.
 */
export function parseRezerwacja(body: unknown): Rezerwacja | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;

  const imie = text(b.imie);
  const email = text(b.email);
  const telefon = text(b.telefon);
  const potrzeba = text(b.potrzeba);
  const wiadomosc = text(b.wiadomosc);
  const dostarczamy = b.dostarczamy;
  const start = Date.parse(text(b.start));
  const end = Date.parse(text(b.end));
  const known = DOSTARCZAMY_OPTIONS.map((o) => o.value);

  const valid =
    imie.length > 0 &&
    imie.length <= MAX_NAME &&
    !/[\r\n]/.test(imie) &&
    email.length <= MAX_EMAIL &&
    EMAIL.test(email) &&
    isValidPhone(telefon) &&
    b.zgodaRegulamin === true &&
    POTRZEBY_OPTIONS.includes(potrzeba) &&
    Array.isArray(dostarczamy) &&
    dostarczamy.every((d) => typeof d === "string" && known.includes(d)) &&
    wiadomosc.length <= MAX_MESSAGE &&
    Number.isFinite(start) &&
    Number.isFinite(end);
  if (!valid) return null;

  return {
    imie,
    email,
    telefon,
    zgodaTelefon: b.zgodaTelefon === true,
    potrzeba,
    dostarczamy: dostarczamy as string[],
    wiadomosc,
    range: { start, end },
  };
}

/** The request in the plain-text layout the studio already knows. */
function details(data: Rezerwacja) {
  return [
    "TERMIN",
    formatRange(data.range),
    "",
    "KONTAKT",
    `Imię: ${data.imie}`,
    `E-mail: ${data.email}`,
    `Telefon: ${data.telefon}`,
    `Kontakt telefoniczny: ${
      data.zgodaTelefon
        ? "TAK, klient zgadza się na telefon"
        : "NIE, kontaktuj się przez WhatsApp"
    }`,
    "",
    "ZAPYTANIE",
    `Czego potrzebuje: ${data.potrzeba}`,
    "",
    "DODATKOWE POTRZEBY (Co dostarczamy?)",
    ...DOSTARCZAMY_OPTIONS.map(
      ({ label, value }) =>
        `  [${data.dostarczamy.includes(value) ? "x" : " "}] ${label}`,
    ),
    "",
    "WIADOMOŚĆ",
    data.wiadomosc || "—",
  ].join("\n");
}

/** Google Calendar's colour "Banana" (yellow), for bookings still pending. */
export const PENDING_COLOR = "5";

export const pendingSummary = (imie: string, potrzeba: string) =>
  `[OCZEKUJE] ${imie}${potrzeba ? `: ${potrzeba}` : ""}`;

export const PENDING_HEADER =
  "Rezerwacja ze strony, oczekuje na zatwierdzenie.";

/** Who booked and what, kept on the event for the booking's later steps. */
function bookingProperties(data: Rezerwacja) {
  return {
    labbBooking: "1",
    labbStatus: "pending",
    clientName: data.imie,
    clientEmail: data.email,
    clientPhone: data.telefon,
    phoneOk: data.zgodaTelefon ? "1" : "0",
    need: data.potrzeba,
    extras: data.dostarczamy.join(","),
  };
}

/**
 * The Pending Booking as a Google Calendar event. Its time is the Rental Time
 * only; the app adds the Buffer itself when it reads the calendar.
 */
export function buildPendingEvent(data: Rezerwacja) {
  const at = (ms: number) => ({
    dateTime: new Date(ms).toISOString(),
    timeZone: "Europe/Warsaw",
  });
  return {
    summary: pendingSummary(data.imie, data.potrzeba),
    description: [PENDING_HEADER, "", details(data)].join("\n"),
    start: at(data.range.start),
    end: at(data.range.end),
    status: "tentative",
    colorId: PENDING_COLOR,
    extendedProperties: { private: bookingProperties(data) },
  };
}

/** An email in both forms: HTML from `app/emails`, plain text as fallback. */
export type Mail = { subject: string; text: string; html: string };

export function buildStudioMail(
  data: Rezerwacja,
  eventLink?: string,
  manageUrl = MANAGE_BOOKING_URL,
): Mail {
  return {
    subject: `Nowa rezerwacja (oczekuje): ${data.imie}, ${formatRange(data.range)}`,
    text: [
      details(data),
      ...(eventLink ? ["", `Wydarzenie: ${eventLink}`] : []),
    ].join("\n"),
    html: studioBookingHtml(data, eventLink, manageUrl),
  };
}

export function buildClientMail(
  data: Rezerwacja,
  manageUrl = MANAGE_BOOKING_URL,
): Mail {
  return {
    subject: "LABB Studio: otrzymaliśmy zgłoszenie rezerwacji",
    text: [
      `Dzień dobry ${data.imie},`,
      "",
      "dziękujemy za zgłoszenie rezerwacji studia LABB.",
      "",
      `Termin: ${formatRange(data.range)}`,
      `Czego potrzebujesz: ${data.potrzeba}`,
      "",
      "Termin jest wstępnie zablokowany i czeka na potwierdzenie. Odezwiemy się wkrótce, zwykle w ciągu 24 godzin.",
      "",
      `Zarządzaj swoją rezerwacją: ${manageUrl}`,
      "",
      "Jeśli chcesz doprecyzować swoje zgłoszenie, odpowiedz na tę wiadomość albo zadzwoń do nas.",
      "",
      "Do zobaczenia w studiu,",
      "Zespół LABB",
    ].join("\n"),
    html: clientBookingHtml(data, manageUrl),
  };
}
