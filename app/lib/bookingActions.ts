/*
 * What the holder of a manage link may do with a booking, and doing it:
 * the studio approves or rejects a pending booking and cancels an approved
 * one; the client cancels it or moves it to another time, up to two days
 * before. Each step changes the calendar first, then emails; a failed email
 * never undoes the change. Server-only.
 */

import {
  RANGE_PROBLEM_MESSAGES,
  validateRange,
  type Interval,
} from "./availability";
import {
  canClientChange,
  confirmChanges,
  readBooking,
  rescheduleChanges,
  type BookingRecord,
} from "./bookingEvent";
import { manageLinks, type LinkClaims } from "./bookingLink";
import { sendBookingMail, studioAddress } from "./bookingMail";
import { clearBusyTimeCache, fetchBusyTime } from "./busyTime";
import { STUDIO_PHONE, STUDIO_WEBSITE } from "./contact";
import {
  deleteEvent,
  getEvent,
  patchEvent,
  type FullEvent,
} from "./googleCalendar";
import type { Mail } from "./rezerwacja";
import { warsawDate } from "./warsawTime";
import {
  approvedClientMail,
  cancelledByClientMail,
  cancelledByClientStudioMail,
  cancelledByStudioMail,
  rejectedClientMail,
  rescheduledByStudioMail,
  rescheduledClientMail,
  rescheduledStudioMail,
} from "../emails/powiadomienia";

export const BOOKING_ACTIONS = [
  "approve",
  "reject",
  "cancel",
  "reschedule",
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number];

export type ActionResult =
  | { ok: true; message: string; manageUrl?: string }
  | { ok: false; status: number; message: string };

const fail = (status: number, message: string): ActionResult => ({
  ok: false,
  status,
  message,
});

export const GONE = "Rezerwacja nie istnieje (usunięta lub odrzucona).";
export const TOO_LATE = `Termin zmian minął: rezerwację można odwołać albo przenieść do 2 dni przed jej dniem. Zadzwoń do nas: ${STUDIO_PHONE}.`;

/** Which actions a role may take on a booking in its current status. */
export function allowedActions(
  role: LinkClaims["role"],
  booking: BookingRecord,
  now: number,
): BookingAction[] {
  if (role === "studio") {
    return booking.status === "pending"
      ? ["approve", "reject", "reschedule"]
      : ["cancel", "reschedule"];
  }
  return canClientChange(booking.range, now) ? ["cancel", "reschedule"] : [];
}

/** Why an action can't be taken, for the role and status at hand. */
function refusal(
  role: LinkClaims["role"],
  action: BookingAction,
  booking: BookingRecord,
): ActionResult {
  if (role === "klient") {
    return action === "cancel" || action === "reschedule"
      ? fail(403, TOO_LATE)
      : fail(403, "Ten link nie pozwala na tę zmianę.");
  }
  if (action === "approve" && booking.status === "confirmed") {
    return fail(409, "Rezerwacja jest już zatwierdzona.");
  }
  if (action === "reject" && booking.status === "confirmed") {
    return fail(
      409,
      "Zatwierdzonej rezerwacji nie można odrzucić. Odwołaj ją.",
    );
  }
  if (action === "cancel" && booking.status === "pending") {
    return fail(409, "Oczekującej rezerwacji nie odwołuje się. Odrzuć ją.");
  }
  return fail(403, "Ten link nie pozwala na tę zmianę.");
}

async function send(mail: Mail, to: string, replyTo: string) {
  try {
    await sendBookingMail({ ...mail, to, replyTo });
  } catch (e) {
    console.error(`Błąd wysyłki maila „${mail.subject}”:`, e);
  }
}

/** Emails the client and/or the studio; skipped if mail isn't configured. */
async function notify(
  booking: BookingRecord,
  { client, studio }: { client?: Mail; studio?: Mail },
) {
  const studioMail = studioAddress();
  if (!studioMail) {
    console.error("GMAIL_USER nie jest ustawiony w .env: brak maili");
    return;
  }
  if (studio) await send(studio, studioMail, booking.email);
  if (client && booking.email) await send(client, booking.email, studioMail);
}

function parseRange(start: unknown, end: unknown): Interval | null {
  const s = typeof start === "string" ? Date.parse(start) : NaN;
  const e = typeof end === "string" ? Date.parse(end) : NaN;
  return Number.isFinite(s) && Number.isFinite(e) ? { start: s, end: e } : null;
}

/**
 * Moves the booking to `range`, if it is free (the booking itself aside).
 * The client's move waits for approval again and both sides get an email;
 * the studio's keeps the status and only the client is told.
 */
async function reschedule(
  role: LinkClaims["role"],
  booking: BookingRecord,
  event: FullEvent,
  range: Interval,
  now: number,
): Promise<ActionResult> {
  const day = warsawDate(range.start);
  const busy = await fetchBusyTime(day, day, booking.id);
  const problems = validateRange(range, busy, now);
  if (problems.includes("overlap")) {
    return fail(409, "Ten termin właśnie został zajęty. Wybierz inny.");
  }
  if (problems.length > 0) {
    return fail(400, RANGE_PROBLEM_MESSAGES[problems[0]]);
  }

  const byStudio = role === "studio";
  const saved = await patchEvent(
    booking.id,
    rescheduleChanges(booking, event, range, { keepStatus: byStudio }),
  );
  clearBusyTimeCache();
  const links = manageLinks(booking.id, range);

  if (byStudio) {
    const moved: BookingRecord = { ...booking, range };
    await notify(moved, {
      client: rescheduledByStudioMail(
        moved,
        booking.range,
        links?.klient ?? STUDIO_WEBSITE,
      ),
    });
    return {
      ok: true,
      message: "Termin zmieniony. Klient dostał wiadomość z nowym terminem.",
      manageUrl: links?.studio,
    };
  }

  const moved: BookingRecord = { ...booking, range, status: "pending" };
  await notify(moved, {
    studio: rescheduledStudioMail(
      moved,
      booking.range,
      links?.studio ?? STUDIO_WEBSITE,
      saved.htmlLink,
    ),
    client: rescheduledClientMail(
      moved,
      booking.range,
      links?.klient ?? STUDIO_WEBSITE,
    ),
  });
  return {
    ok: true,
    message:
      "Termin zmieniony. Nowy termin czeka na potwierdzenie studia, a potwierdzenie zmiany wysłaliśmy na Twój e-mail.",
    manageUrl: links?.klient,
  };
}

/**
 * Takes `action` on the booking a verified link points to. Google errors
 * propagate; the caller turns them into a 502.
 */
export async function runBookingAction(
  claims: LinkClaims,
  action: BookingAction,
  body: { start?: unknown; end?: unknown },
  now: number,
): Promise<ActionResult> {
  const event = await getEvent(claims.id);
  const booking = event && readBooking(event);
  if (!event || !booking) return fail(410, GONE);

  if (!allowedActions(claims.role, booking, now).includes(action)) {
    return refusal(claims.role, action, booking);
  }

  switch (action) {
    case "approve": {
      await patchEvent(booking.id, confirmChanges(booking, event));
      const links = manageLinks(booking.id, booking.range);
      await notify(booking, {
        client: approvedClientMail(booking, links?.klient ?? STUDIO_WEBSITE),
      });
      return {
        ok: true,
        message: "Rezerwacja zatwierdzona. Klient dostał potwierdzenie.",
      };
    }
    case "reject":
      await deleteEvent(booking.id);
      clearBusyTimeCache();
      await notify(booking, { client: rejectedClientMail(booking) });
      return {
        ok: true,
        message:
          "Rezerwacja odrzucona. Termin jest znowu wolny, a klient dostał wiadomość.",
      };
    case "cancel":
      await deleteEvent(booking.id);
      clearBusyTimeCache();
      if (claims.role === "studio") {
        await notify(booking, { client: cancelledByStudioMail(booking) });
        return {
          ok: true,
          message:
            "Rezerwacja odwołana. Termin jest wolny, a klient dostał wiadomość.",
        };
      }
      await notify(booking, {
        studio: cancelledByClientStudioMail(booking),
        client: cancelledByClientMail(booking),
      });
      return {
        ok: true,
        message:
          "Rezerwacja odwołana. Potwierdzenie wysłaliśmy na Twój e-mail.",
      };
    case "reschedule": {
      const range = parseRange(body.start, body.end);
      if (!range) return fail(400, "Wybierz nowy termin.");
      return reschedule(claims.role, booking, event, range, now);
    }
  }
}
