/*
 * The calendar view's day grid: quarter-hour cells from opening to closing time,
 * and how a selection of cells turns into a Rental Time and its label.
 */

import { BOOKING_RULES, type Interval } from "./availability";
import {
  warsawDate,
  warsawInstant,
  warsawMinutes,
  weekdayIndex,
} from "./warsawTime";

const { openFrom, openUntil, stepMinutes, durationStepMinutes } = BOOKING_RULES;

export const SLOTS_PER_DAY = (openUntil - openFrom) / stepMinutes;

/** One quarter-hour cell: `slot` 0 starts at opening time. */
export type Cell = { date: string; slot: number };

export function slotMinutes(slot: number) {
  return openFrom + slot * stepMinutes;
}

function clock(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
}

/** Start time of the cell, e.g. "8:30". */
export function slotLabel(slot: number) {
  return clock(slotMinutes(slot));
}

export function cellInterval({ date, slot }: Cell): Interval {
  const start = warsawInstant(date, slotMinutes(slot));
  return { start, end: start + stepMinutes * 60_000 };
}

/**
 * The Rental Time a selection from `anchor` to `current` stands for: it
 * covers every cell between them, rounded up to whole hours. Selecting
 * downwards keeps the anchor's start, upwards keeps the anchor's end. A
 * range the rounding pushes past opening hours slides back inside them.
 * A selection stays within one day: `current.date` is taken to be the same.
 */
export function selectionToRange(anchor: Cell, current: Cell): Interval {
  const { date } = anchor;
  const first = Math.min(anchor.slot, current.slot);
  const last = Math.max(anchor.slot, current.slot);
  const covered = (last - first + 1) * stepMinutes;
  const minutes =
    Math.ceil(covered / durationStepMinutes) * durationStepMinutes;

  let start =
    current.slot < anchor.slot
      ? slotMinutes(anchor.slot) + stepMinutes - minutes
      : slotMinutes(anchor.slot);
  start = Math.max(openFrom, Math.min(start, openUntil - minutes));
  return {
    start: warsawInstant(date, start),
    end: warsawInstant(date, start + minutes),
  };
}

export const WEEKDAYS_SHORT = ["pon", "wt", "śr", "czw", "pt", "sob", "nd"];

/** "dd.mm" of a "YYYY-MM-DD" date. */
export function shortDate(date: string) {
  return `${date.slice(8, 10)}.${date.slice(5, 7)}`;
}

function duration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(" ");
}

/** E.g. "14:00–17:00", in Polish time. */
export function formatHours({ start, end }: Interval) {
  return `${clock(warsawMinutes(start))}–${clock(warsawMinutes(end))}`;
}

/** E.g. "1 h 30 min". */
export function formatDuration({ start, end }: Interval) {
  return duration(Math.round((end - start) / 60_000));
}

/** E.g. "pt 15.01" for "2027-01-15". */
export function formatDay(date: string) {
  return `${WEEKDAYS_SHORT[weekdayIndex(date)]} ${shortDate(date)}`;
}

/** E.g. "pt 15.01, 14:00–17:00 (3 h)", in Polish time. */
export function formatRange(range: Interval) {
  const day = formatDay(warsawDate(range.start));
  return `${day}, ${formatHours(range)} (${formatDuration(range)})`;
}
