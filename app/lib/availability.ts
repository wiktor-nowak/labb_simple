/*
 * Busy Time and booking rules (see GLOSSARY.md, "Booking"). Pure logic, no
 * I/O: the calendar view and the server check use the same functions, so a
 * range the page offers is a range the server accepts, and vice versa.
 */

import {
  addDays,
  addMonths,
  warsawDate,
  warsawInstant,
  warsawMinutes,
} from "./warsawTime";

const MINUTE = 60_000;

export const BOOKING_RULES = {
  /** Opening hours in Polish time, minutes after midnight (8:00–22:00). */
  openFrom: 8 * 60,
  openUntil: 22 * 60,
  /** A booking starts on a quarter hour and lasts whole hours, at least one. */
  stepMinutes: 15,
  minMinutes: 60,
  durationStepMinutes: 60,
  /** Bookable from tomorrow on. */
  leadDays: 1,
  bufferMinutes: 60,
  horizonMonths: 3,
};

/** The part of a Google Calendar event the availability needs. */
export type CalendarEvent = {
  id?: string;
  status?: string;
  transparency?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
};

/** Half-open time range [start, end) in epoch ms. */
export type Interval = { start: number; end: number };

function isAllDay({ start }: CalendarEvent) {
  return !start.dateTime && !!start.date;
}

function eventInterval({ start, end }: CalendarEvent): Interval | null {
  if (start.dateTime && end.dateTime) {
    return { start: Date.parse(start.dateTime), end: Date.parse(end.dateTime) };
  }
  // All-day: the end date is exclusive, so the event ends at its midnight.
  if (start.date && end.date) {
    return {
      start: warsawInstant(start.date, 0),
      end: warsawInstant(end.date, 0),
    };
  }
  return null;
}

/**
 * Busy Time: every blocking event widened by the Buffer on both sides,
 * sorted and merged where they overlap or touch. Cancelled events block
 * nothing, nor do timed events marked "show as available" (transparent). An
 * all-day event always blocks its days: Google marks those "available" by
 * default.
 */
export function toBusyIntervals(
  events: CalendarEvent[],
  bufferMinutes = BOOKING_RULES.bufferMinutes,
): Interval[] {
  const buffer = bufferMinutes * MINUTE;
  const widened = events
    .filter(
      (e) =>
        e.status !== "cancelled" &&
        (e.transparency !== "transparent" || isAllDay(e)),
    )
    .map(eventInterval)
    .filter((i): i is Interval => i !== null && i.end > i.start)
    .map((i) => ({ start: i.start - buffer, end: i.end + buffer }))
    .sort((a, b) => a.start - b.start);

  const merged: Interval[] = [];
  for (const interval of widened) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end);
    } else {
      merged.push({ ...interval });
    }
  }
  return merged;
}

export type RangeProblem =
  | "overlap"
  | "outside-hours"
  | "too-short"
  | "partial-hour"
  | "off-grid"
  | "too-soon"
  | "beyond-horizon";

export const RANGE_PROBLEM_MESSAGES: Record<RangeProblem, string> = {
  overlap: "Wybrany czas nachodzi na zajęty termin.",
  "outside-hours":
    "Rezerwacja musi się zmieścić w godzinach 8:00–22:00 jednego dnia.",
  "too-short": "Minimalny czas wynajmu to 1 godzina.",
  "partial-hour": "Studio wynajmujemy na pełne godziny.",
  "off-grid": "Początek musi wypadać o pełnej godzinie lub co kwadrans.",
  "too-soon": "Rezerwacje przyjmujemy najwcześniej na jutro.",
  "beyond-horizon": "Rezerwujemy najwyżej 3 miesiące do przodu.",
};

/** First day a booking may fall on: tomorrow in Warsaw. */
export function firstBookableDate(now: number): string {
  return addDays(warsawDate(now), BOOKING_RULES.leadDays);
}

/** Last day a booking may fall on, counted from today in Warsaw. */
export function lastBookableDate(now: number): string {
  return addMonths(warsawDate(now), BOOKING_RULES.horizonMonths);
}

function onGrid(ms: number) {
  return (
    ms % MINUTE === 0 && warsawMinutes(ms) % BOOKING_RULES.stepMinutes === 0
  );
}

/** Every rule the Rental Time `range` breaks; empty when it can be booked. */
export function validateRange(
  range: Interval,
  busy: Interval[],
  now: number,
): RangeProblem[] {
  const { start, end } = range;
  const problems: RangeProblem[] = [];

  const minutes = (end - start) / MINUTE;
  if (minutes < BOOKING_RULES.minMinutes) {
    problems.push("too-short");
  } else if (minutes % BOOKING_RULES.durationStepMinutes !== 0) {
    problems.push("partial-hour");
  }
  if (!onGrid(start) || !onGrid(end)) {
    problems.push("off-grid");
  }
  const sameDay = warsawDate(start) === warsawDate(end);
  if (
    end > start &&
    (!sameDay ||
      warsawMinutes(start) < BOOKING_RULES.openFrom ||
      warsawMinutes(end) > BOOKING_RULES.openUntil)
  ) {
    problems.push("outside-hours");
  }
  if (warsawDate(start) < firstBookableDate(now)) {
    problems.push("too-soon");
  }
  if (warsawDate(start) > lastBookableDate(now)) {
    problems.push("beyond-horizon");
  }
  // Touching a busy edge is fine: the Buffer hour is shared.
  if (busy.some((b) => start < b.end && b.start < end)) {
    problems.push("overlap");
  }
  return problems;
}
