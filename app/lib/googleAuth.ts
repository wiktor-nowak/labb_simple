import { JWT } from "google-auth-library";
import { getGoogleCalendarEnv } from "./bookingEnv";

/* Events only: enough to read, add, change and delete bookings, nothing else. */
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events";

let client: JWT | null = null;

/**
 * Server-only: the service account's client. One per process; it caches the
 * access token and fetches a new one when it expires.
 */
export function getCalendarAuth(): JWT {
  if (!client) {
    const { serviceAccountEmail, privateKey } = getGoogleCalendarEnv();
    client = new JWT({
      email: serviceAccountEmail,
      key: privateKey,
      scopes: [CALENDAR_SCOPE],
    });
  }
  return client;
}
