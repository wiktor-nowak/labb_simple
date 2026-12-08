/*
 * Busy Time of whole Warsaw days, read from the Booking Calendar and kept in
 * this process's memory for a minute, so the calendar page doesn't hit the
 * Google API limits. Server-only.
 */

import { BOOKING_RULES, toBusyIntervals, type Interval } from "./availability";
import { listEvents } from "./googleCalendar";
import { addDays, warsawInstant } from "./warsawTime";

const TTL_MS = 60_000;
const cache = new Map<string, { expires: number; busy: Interval[] }>();

export function clearBusyTimeCache() {
  cache.clear();
}

/**
 * Busy Time touching the days `from`…`to` (inclusive, "YYYY-MM-DD"), read
 * straight from Google: for checking a booking just before saving it.
 * `exclude` leaves out one event, a booking being moved to another time.
 */
export async function fetchBusyTime(
  from: string,
  to: string,
  exclude?: string,
): Promise<Interval[]> {
  // Events just outside the days still reach into them with their Buffer.
  const buffer = BOOKING_RULES.bufferMinutes * 60_000;
  const events = await listEvents(
    warsawInstant(from, 0) - buffer,
    warsawInstant(addDays(to, 1), 0) + buffer,
  );
  return toBusyIntervals(
    exclude ? events.filter((e) => e.id !== exclude) : events,
  );
}

/** Like `fetchBusyTime`, but answered from memory for up to a minute. */
export async function getBusyTime(
  from: string,
  to: string,
): Promise<Interval[]> {
  const key = `${from}|${to}`;
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.busy;

  const busy = await fetchBusyTime(from, to);

  for (const [k, v] of cache) if (v.expires <= now) cache.delete(k);
  cache.set(key, { expires: now + TTL_MS, busy });
  return busy;
}
