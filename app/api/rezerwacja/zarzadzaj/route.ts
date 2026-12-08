import { NextResponse } from "next/server";
import {
  BOOKING_ACTIONS,
  runBookingAction,
  type BookingAction,
} from "../../../lib/bookingActions";
import { getBookingSecret } from "../../../lib/bookingEnv";
import { verifyLink } from "../../../lib/bookingLink";

const MAX_BODY_CHARS = 2_000;

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

/**
 * An action on one booking, from the manage page: the body carries the
 * signed link's fields (id, r, exp, sig), the action and, to move the
 * booking, its new start and end. The link is checked again here: the page
 * that showed the buttons only read it.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_CHARS) return error("Niepoprawne zapytanie.", 413);

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return error("Niepoprawne zapytanie.", 400);
  }

  let secret: string;
  try {
    secret = getBookingSecret();
  } catch (e) {
    console.error(e);
    return error("Zarządzanie rezerwacjami nie jest skonfigurowane.", 500);
  }

  const now = Date.now();
  const claims = verifyLink(
    body as Record<string, string | undefined>,
    secret,
    now,
  );
  if (!claims) return error("Link jest nieprawidłowy albo wygasł.", 403);

  const action = body.action;
  if (!BOOKING_ACTIONS.includes(action as BookingAction)) {
    return error("Nieznana akcja.", 400);
  }

  try {
    const result = await runBookingAction(
      claims,
      action as BookingAction,
      body,
      now,
    );
    return result.ok
      ? NextResponse.json({
          message: result.message,
          ...(result.manageUrl && { manageUrl: result.manageUrl }),
        })
      : error(result.message, result.status);
  } catch (e) {
    console.error("Błąd zmiany rezerwacji w Google Calendar:", e);
    return error(
      "Nie udało się połączyć z kalendarzem. Spróbuj ponownie.",
      502,
    );
  }
}
