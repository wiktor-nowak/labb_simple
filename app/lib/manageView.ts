/*
 * What the manage page shows for a link: only reads the calendar, never
 * changes it (mail scanners open links on their own). Server-only.
 */

import { telHref } from "../emails/base";
import type { Interval } from "./availability";
import type { Reschedule } from "../components/RescheduleForm";
import {
  GONE,
  TOO_LATE,
  allowedActions,
  type BookingAction,
} from "./bookingActions";
import { getBookingSecret } from "./bookingEnv";
import {
  clientDeadline,
  readBooking,
  type BookingRecord,
  type BookingStatus,
} from "./bookingEvent";
import { linkParams, verifyLink, type LinkRole } from "./bookingLink";
import { formatDay, formatRange } from "./bookingSelection";
import { getEvent } from "./googleCalendar";
import { warsawDate } from "./warsawTime";
import { DOSTARCZAMY_OPTIONS } from "./wynajem";

export type Detail = { label: string; value: string; href?: string };

export type ManageView =
  | { kind: "invalid" }
  | { kind: "gone" }
  | { kind: "error" }
  | {
      kind: "ok";
      role: LinkRole;
      status: BookingStatus;
      name: string;
      term: string;
      range: Interval;
      details: Detail[];
      actions: BookingAction[];
      /** Last day the client may cancel or move it, e.g. "śr 13.01". */
      deadline: string;
      /** The verified link's query, to send back with an action. */
      query: string;
    };

type Query = Record<string, string | string[] | undefined>;

function extras(b: BookingRecord) {
  return DOSTARCZAMY_OPTIONS.filter((o) => b.dostarczamy.includes(o.value)).map(
    (o) => o.label,
  );
}

function details(role: LinkRole, b: BookingRecord): Detail[] {
  if (role === "klient") {
    const items = [b.potrzeba, ...extras(b)].filter(Boolean);
    return items.length
      ? [{ label: "Co dostarczamy", value: items.join(", ") }]
      : [];
  }
  return [
    { label: "E-mail", value: b.email, href: `mailto:${b.email}` },
    ...(b.telefon
      ? [{ label: "Telefon", value: b.telefon, href: telHref(b.telefon) }]
      : []),
    {
      label: "Kontakt telefoniczny",
      value: b.zgodaTelefon ? "Tak" : "Nie, przez WhatsApp",
    },
    ...(b.potrzeba ? [{ label: "Czego potrzebuje", value: b.potrzeba }] : []),
    { label: "Co dostarczamy", value: extras(b).join(", ") || "—" },
  ];
}

export async function loadManageView(
  query: Query,
  now: number,
): Promise<ManageView> {
  let secret: string;
  try {
    secret = getBookingSecret();
  } catch (e) {
    console.error(e);
    return { kind: "invalid" };
  }
  const claims = verifyLink(query, secret, now);
  if (!claims) return { kind: "invalid" };

  let booking: BookingRecord | null;
  try {
    const event = await getEvent(claims.id);
    booking = event && readBooking(event);
  } catch (e) {
    console.error("Błąd odczytu rezerwacji z Google Calendar:", e);
    return { kind: "error" };
  }
  if (!booking) return { kind: "gone" };

  return {
    kind: "ok",
    role: claims.role,
    status: booking.status,
    name: booking.imie,
    term: formatRange(booking.range),
    range: booking.range,
    details: details(claims.role, booking),
    actions: allowedActions(claims.role, booking, now),
    deadline: formatDay(clientDeadline(booking.range)),
    query: linkParams(claims, secret),
  };
}

export type RescheduleView =
  | { kind: "none" }
  | { kind: "ok"; reschedule: Reschedule }
  | { kind: "refused"; message: string };

/**
 * For the calendar page: a manage link in the query switches it to moving
 * that booking, if the link is valid and (for the client) not too late.
 * Without a link it is the ordinary calendar.
 */
export async function loadReschedule(
  query: Query,
  now: number,
): Promise<RescheduleView> {
  if (!query.sig) return { kind: "none" };

  const view = await loadManageView(query, now);
  const refused = (message: string) => ({ kind: "refused" as const, message });
  switch (view.kind) {
    case "invalid":
      return refused("Link do zmiany terminu jest nieprawidłowy albo wygasł.");
    case "gone":
      return refused(GONE);
    case "error":
      return refused(
        "Nie udało się wczytać rezerwacji. Odśwież stronę za chwilę.",
      );
  }
  if (!view.actions.includes("reschedule")) return refused(TOO_LATE);
  return {
    kind: "ok",
    reschedule: {
      query: view.query,
      term: view.term,
      date: warsawDate(view.range.start),
      role: view.role,
    },
  };
}
