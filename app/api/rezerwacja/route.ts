import { NextResponse } from "next/server";
import { validateRange } from "../../lib/availability";
import { manageLinks, type ManageLinks } from "../../lib/bookingLink";
import { sendBookingMail, studioAddress } from "../../lib/bookingMail";
import { clearBusyTimeCache, fetchBusyTime } from "../../lib/busyTime";
import { createEvent } from "../../lib/googleCalendar";
import { createRateLimiter } from "../../lib/rateLimit";
import {
  buildClientMail,
  buildPendingEvent,
  buildStudioMail,
  parseRezerwacja,
  type Rezerwacja,
} from "../../lib/rezerwacja";
import { warsawDate } from "../../lib/warsawTime";

// Each request creates a calendar event, so spam is capped per address.
const limiter = createRateLimiter({ limit: 5, windowMs: 60 * 60_000 });

/** Far above any real request (the message is capped at 3000 characters). */
const MAX_BODY_CHARS = 20_000;

function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

/** Emails the studio and the client; true if the client's email went out. */
async function notify(
  data: Rezerwacja,
  links: ManageLinks | null,
  eventLink?: string,
) {
  const studio = studioAddress();
  if (!studio) {
    console.error(
      "GMAIL_USER nie jest ustawiony w .env: brak maili o rezerwacji",
    );
    return false;
  }
  try {
    await sendBookingMail({
      ...buildStudioMail(data, eventLink, links?.studio),
      to: studio,
      replyTo: data.email,
    });
  } catch (e) {
    console.error("Błąd wysyłki maila o rezerwacji do studia:", e);
  }
  try {
    await sendBookingMail({
      ...buildClientMail(data, links?.klient),
      to: data.email,
      replyTo: studio,
    });
    return true;
  } catch (e) {
    console.error("Błąd wysyłki potwierdzenia rezerwacji do klienta:", e);
    return false;
  }
}

/**
 * A booking request from the calendar's panel. Checks the data and the time
 * against the calendar as it is now, saves a Pending Booking, then emails.
 * Without an event no email goes out; a failed email keeps the booking.
 */
export async function POST(request: Request) {
  if (!limiter.hit(clientIp(request), Date.now())) {
    return error("Zbyt wiele zgłoszeń. Spróbuj ponownie za jakiś czas.", 429);
  }

  const declared = Number(request.headers.get("content-length"));
  if (declared > MAX_BODY_CHARS) return error("Zgłoszenie jest za duże.", 413);
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS)
    return error("Zgłoszenie jest za duże.", 413);

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return error("Brak wymaganych danych.", 400);
  }

  // Honeypot: only bots fill the hidden field. They see success, nothing happens.
  const website = (body as { website?: unknown } | null)?.website;
  if (typeof website === "string" && website.trim()) {
    return NextResponse.json({ success: true, emailSent: true });
  }

  const data = parseRezerwacja(body);
  if (!data) return error("Brak wymaganych danych.", 400);

  let problems;
  try {
    const day = warsawDate(data.range.start);
    const busy = await fetchBusyTime(day, day);
    problems = validateRange(data.range, busy, Date.now());
  } catch (e) {
    console.error("Błąd sprawdzania dostępności przy rezerwacji:", e);
    return error("Nie udało się sprawdzić dostępności. Spróbuj ponownie.", 502);
  }
  if (problems.includes("overlap")) {
    return error("Ten termin właśnie został zajęty. Wybierz inny.", 409);
  }
  if (problems.length > 0) return error("Niepoprawny termin.", 400);

  let created;
  try {
    created = await createEvent(buildPendingEvent(data));
  } catch (e) {
    console.error("Błąd zapisu rezerwacji w Google Calendar:", e);
    return error("Nie udało się zapisać rezerwacji.", 500);
  }
  clearBusyTimeCache();

  const links = manageLinks(created.id, data.range);
  const emailSent = await notify(data, links, created.htmlLink);
  return NextResponse.json({ success: true, emailSent });
}
