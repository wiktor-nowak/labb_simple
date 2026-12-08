/*
 * A booking as it lives in Google Calendar after it was made: reading it
 * back from its event, and the changes that approve it or move it to
 * another time. Also the client's deadline for changes. Pure.
 */

import { BOOKING_RULES, type Interval } from "./availability";
import { formatHours, formatRange } from "./bookingSelection";
import type { FullEvent } from "./googleCalendar";
import { PENDING_COLOR, PENDING_HEADER, pendingSummary } from "./rezerwacja";
import { addDays, warsawDate } from "./warsawTime";

export type BookingStatus = "pending" | "confirmed";

export type BookingRecord = {
  id: string;
  status: BookingStatus;
  range: Interval;
  imie: string;
  email: string;
  telefon: string;
  zgodaTelefon: boolean;
  potrzeba: string;
  dostarczamy: string[];
  htmlLink?: string;
};

/** Google Calendar's colour "Basil" (green), for approved bookings. */
const CONFIRMED_COLOR = "10";

const at = (ms: number) => ({
  dateTime: new Date(ms).toISOString(),
  timeZone: "Europe/Warsaw",
});

/**
 * The booking behind an event the site created, or null for any other
 * event (added by hand, all-day, malformed). Events from before the phone
 * and services were stored read with those empty.
 */
export function readBooking(event: FullEvent): BookingRecord | null {
  const p = event.extendedProperties?.private;
  const start = Date.parse(event.start.dateTime ?? "");
  const end = Date.parse(event.end.dateTime ?? "");
  if (
    p?.labbBooking !== "1" ||
    !Number.isFinite(start) ||
    !Number.isFinite(end)
  )
    return null;

  return {
    id: event.id,
    status: p.labbStatus === "confirmed" ? "confirmed" : "pending",
    range: { start, end },
    imie: p.clientName ?? "",
    email: p.clientEmail ?? "",
    telefon: p.clientPhone ?? "",
    zgodaTelefon: p.phoneOk === "1",
    potrzeba: p.need ?? "",
    dostarczamy: p.extras ? p.extras.split(",") : [],
    htmlLink: event.htmlLink,
  };
}

/** The description from its "TERMIN" block on: the client's details. */
function detailsPart(description = "") {
  const from = description.indexOf("TERMIN\n");
  return from >= 0 ? description.slice(from) : description;
}

function withTerm(details: string, range: Interval) {
  return details.replace(/^TERMIN\n[^\n]*/, `TERMIN\n${formatRange(range)}`);
}

function privateWith(event: FullEvent, labbStatus: BookingStatus) {
  return { private: { ...event.extendedProperties?.private, labbStatus } };
}

/**
 * Approves the booking: confirmed status, title and colour, and the day's
 * plan with the Buffer for preparing and cleaning up.
 */
export function confirmChanges(booking: BookingRecord, event: FullEvent) {
  const { start, end } = booking.range;
  const buffer = BOOKING_RULES.bufferMinutes * 60_000;
  return {
    status: "confirmed",
    summary: `Wynajem: ${booking.imie}`,
    colorId: CONFIRMED_COLOR,
    description: [
      "Rezerwacja ze strony, zatwierdzona.",
      "",
      "PLAN",
      `Przygotowanie: ${formatHours({ start: start - buffer, end: start })}`,
      `Wynajem: ${formatHours(booking.range)}`,
      `Sprzątanie: ${formatHours({ start: end, end: end + buffer })}`,
      "",
      detailsPart(event.description),
    ].join("\n"),
    extendedProperties: privateWith(event, "confirmed"),
  };
}

/**
 * Moves the booking to `range`. Moved by the client it waits for approval
 * again; moved by the studio (`keepStatus`) an approved one stays approved,
 * with its plan for the new hours.
 */
export function rescheduleChanges(
  booking: BookingRecord,
  event: FullEvent,
  range: Interval,
  { keepStatus = false } = {},
) {
  if (keepStatus && booking.status === "confirmed") {
    const moved = {
      ...event,
      description: withTerm(detailsPart(event.description), range),
    };
    return {
      ...confirmChanges({ ...booking, range }, moved),
      start: at(range.start),
      end: at(range.end),
    };
  }
  return {
    start: at(range.start),
    end: at(range.end),
    status: "tentative",
    summary: pendingSummary(booking.imie, booking.potrzeba),
    colorId: PENDING_COLOR,
    description: [
      `${PENDING_HEADER.replace(/\.$/, "")} (zmiana terminu z ${formatRange(booking.range)}).`,
      "",
      withTerm(detailsPart(event.description), range),
    ].join("\n"),
    extendedProperties: privateWith(event, "pending"),
  };
}

/** The last day ("YYYY-MM-DD") the client may cancel or change the time. */
export function clientDeadline(range: Interval) {
  return addDays(warsawDate(range.start), -2);
}

export function canClientChange(range: Interval, now: number) {
  return warsawDate(now) <= clientDeadline(range);
}
