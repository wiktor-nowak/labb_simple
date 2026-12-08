/*
 * The booking form's unsent fields and the chosen Rental Time, kept in the
 * visitor's browser (localStorage, never sent to the server) for two days,
 * so closing the panel to change the time, visiting another page or coming
 * back later doesn't lose them. Consent is never kept: it is given anew
 * with every request.
 */

import type { Interval } from "./availability";
import type { WynajemPayload } from "./wynajem";

export type BookingDraft = Omit<WynajemPayload, "termin">;

const DRAFT_KEY = "labb-booking-draft";
const RANGE_KEY = "labb-booking-range";
export const DRAFT_TTL_MS = 2 * 24 * 60 * 60_000;

const STRING_FIELDS = [
  "imie",
  "email",
  "telefon",
  "potrzeba",
  "wiadomosc",
] as const;

function browserStorage(): Storage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

function pick(fields: BookingDraft): BookingDraft {
  const { imie, email, telefon, zgodaTelefon, potrzeba, dostarczamy } = fields;
  return {
    imie,
    email,
    telefon,
    zgodaTelefon,
    potrzeba,
    dostarczamy,
    wiadomosc: fields.wiadomosc,
  };
}

function isDraft(value: unknown): value is BookingDraft {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    STRING_FIELDS.every((f) => typeof v[f] === "string") &&
    typeof v.zgodaTelefon === "boolean" &&
    Array.isArray(v.dostarczamy) &&
    v.dostarczamy.every((d) => typeof d === "string")
  );
}

function save(key: string, value: unknown, now: number, storage?: Storage) {
  try {
    storage?.setItem(key, JSON.stringify({ savedAt: now, value }));
  } catch {
    // Full or blocked storage: the page still works, it just won't remember.
  }
}

/** The saved value, or undefined if none, too old or unreadable. */
function load(key: string, now: number, storage?: Storage): unknown {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return undefined;
    const { savedAt, value } = JSON.parse(raw) as {
      savedAt?: unknown;
      value?: unknown;
    };
    if (typeof savedAt !== "number" || now - savedAt >= DRAFT_TTL_MS) {
      return undefined;
    }
    return value;
  } catch {
    return undefined;
  }
}

function remove(key: string, storage?: Storage) {
  try {
    storage?.removeItem(key);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}

export function saveDraft(
  fields: BookingDraft,
  now: number,
  storage = browserStorage(),
) {
  save(DRAFT_KEY, pick(fields), now, storage);
}

/** The saved fields, or null if there are none or they are older than 2 days. */
export function loadDraft(
  now: number,
  storage = browserStorage(),
): BookingDraft | null {
  const fields = load(DRAFT_KEY, now, storage);
  return isDraft(fields) ? pick(fields) : null;
}

export function clearDraft(storage = browserStorage()) {
  remove(DRAFT_KEY, storage);
}

export function saveRange(
  range: Interval,
  now = Date.now(),
  storage = browserStorage(),
) {
  save(RANGE_KEY, { start: range.start, end: range.end }, now, storage);
}

/**
 * The saved Rental Time, or null. Whether it can still be booked is up to
 * the calendar.
 */
export function loadRange(
  now = Date.now(),
  storage = browserStorage(),
): Interval | null {
  const range = load(RANGE_KEY, now, storage) as Partial<Interval> | undefined;
  return typeof range?.start === "number" &&
    typeof range.end === "number" &&
    Number.isFinite(range.start) &&
    Number.isFinite(range.end)
    ? { start: range.start, end: range.end }
    : null;
}

export function clearRange(storage = browserStorage()) {
  remove(RANGE_KEY, storage);
}
