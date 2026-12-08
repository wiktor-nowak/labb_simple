import { NextResponse } from "next/server";
import { lastBookableDate } from "../../lib/availability";
import { getBookingSecret } from "../../lib/bookingEnv";
import { verifyLink } from "../../lib/bookingLink";
import { fetchBusyTime, getBusyTime } from "../../lib/busyTime";
import { addDays, startOfWeek, warsawDate } from "../../lib/warsawTime";

/** Six weeks, the most one request may ask for. */
const MAX_DAYS = 42;

function isDate(value: string | null): value is string {
  return (
    value !== null &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    addDays(value, 0) === value
  );
}

/**
 * The booking being moved to another time, if the query carries a valid
 * manage link (client's or studio's): it mustn't block its own new time.
 */
function movingBooking(params: URLSearchParams, now: number) {
  if (!params.has("sig")) return null;
  try {
    const claims = verifyLink(
      Object.fromEntries(params),
      getBookingSecret(),
      now,
    );
    return claims?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Busy Time for the days `od`…`do`, as `{ busy: [{ start, end }] }` in ISO.
 * Only times leave the server, never what or whose the events are. Days must
 * lie within the bookable weeks: this week up to the week of the horizon.
 * With a manage link (id, r, exp, sig) the booking it points to is left
 * out, read fresh from Google.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const from = params.get("od");
  const to = params.get("do");
  const now = Date.now();

  const valid =
    isDate(from) &&
    isDate(to) &&
    from <= to &&
    to < addDays(from, MAX_DAYS) &&
    from >= startOfWeek(warsawDate(now)) &&
    to <= addDays(startOfWeek(lastBookableDate(now)), 6);
  if (!valid) {
    return NextResponse.json(
      { error: "Niepoprawny zakres dat." },
      { status: 400 },
    );
  }

  try {
    const moving = movingBooking(params, now);
    const busy = moving
      ? await fetchBusyTime(from, to, moving)
      : await getBusyTime(from, to);
    return NextResponse.json({
      busy: busy.map(({ start, end }) => ({
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
      })),
    });
  } catch (error) {
    console.error("Błąd pobierania dostępności z Google Calendar:", error);
    return NextResponse.json(
      { error: "Nie udało się pobrać dostępności." },
      { status: 502 },
    );
  }
}
