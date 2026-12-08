"use client";

import {
  type CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from "react";
import {
  BOOKING_RULES,
  RANGE_PROBLEM_MESSAGES,
  firstBookableDate,
  lastBookableDate,
  validateRange,
  type Interval,
} from "../lib/availability";
import { clearRange, loadRange, saveRange } from "../lib/bookingDraft";
import {
  SLOTS_PER_DAY,
  WEEKDAYS_SHORT,
  cellInterval,
  formatDuration,
  formatHours,
  formatRange,
  selectionToRange,
  shortDate,
  slotLabel,
  type Cell,
} from "../lib/bookingSelection";
import {
  addDays,
  startOfWeek,
  warsawDate,
  warsawInstant,
  warsawMinutes,
} from "../lib/warsawTime";
import BookingPanel from "./BookingPanel";
import type { Reschedule } from "./RescheduleForm";

type CellStatus = "free" | "busy" | "unavailable" | "loading";

const STATUS_WORDS: Record<CellStatus, string> = {
  free: "wolne",
  busy: "zajęte",
  unavailable: "niedostępne",
  loading: "sprawdzanie",
};

type Availability =
  { key: string; busy: Interval[] } | { key: string; error: true };

type Selection = {
  anchor: Cell;
  current: Cell;
  /** dragging: mouse held; picking: start chosen (one hour), end optional. */
  phase: "dragging" | "picking" | "done";
};

const ARROWS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

const dayLabel = (date: string, index: number) =>
  `${WEEKDAYS_SHORT[index]} ${shortDate(date)}`;
const cellKey = ({ date, slot }: Cell) => `${date}|${slot}`;
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));

/**
 * Week view of Busy Time (one day at a time on mobile), in quarter-hour
 * cells. A visitor marks a Rental Time by dragging with the mouse, or by
 * choosing the start (one hour) and optionally the end cell (touch and
 * keyboard); it is always rounded up to whole hours. Then the booking panel
 * opens.
 * `now` comes from the server render, so the first render matches it.
 * With `reschedule` a client moves their booking: the calendar opens on its
 * week, doesn't count it as busy and doesn't touch the remembered time.
 */
export default function BookingCalendar({
  now,
  reschedule,
}: {
  now: number;
  reschedule?: Reschedule;
}) {
  const today = warsawDate(now);
  const firstDate = firstBookableDate(now);
  const lastDate = lastBookableDate(now);
  const firstWeek = startOfWeek(firstDate);
  const lastWeek = startOfWeek(lastDate);

  const moving = !!reschedule;
  const startDay =
    reschedule && reschedule.date >= firstDate && reschedule.date <= lastDate
      ? reschedule.date
      : firstDate;
  const [weekStart, setWeekStart] = useState(startOfWeek(startDay));
  const [activeDay, setActiveDay] = useState(startDay);
  const [attempt, setAttempt] = useState(0);
  const [availability, setAvailability] = useState<Availability | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [focusCell, setFocusCell] = useState<Cell>({
    date: startDay,
    slot: 0,
  });
  const [panelOpen, setPanelOpen] = useState(false);
  const [booked, setBooked] = useState(false);
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  const lastPointer = useRef("");

  // After the server render: bring back the time chosen on an earlier visit.
  // The server can't see the browser's storage, so this can only happen in
  // an effect, once, after hydration.
  useEffect(() => {
    if (moving) return;
    const saved = loadRange();
    const restored = saved && rangeToSelection(saved, firstDate, lastDate);
    if (!restored) return;
    const { date } = restored.anchor;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- see above
    setWeekStart(startOfWeek(date));
    setActiveDay(date);
    setFocusCell(restored.anchor);
    setSelection(restored);
  }, [firstDate, lastDate, moving]);

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const weekEnd = days[6];
  const url = `/api/dostepnosc?od=${weekStart}&do=${weekEnd}${
    reschedule ? `&${reschedule.query}` : ""
  }`;
  const key = `${url}#${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as {
          busy: { start: string; end: string }[];
        };
        setAvailability({
          key,
          busy: data.busy.map((b) => ({
            start: Date.parse(b.start),
            end: Date.parse(b.end),
          })),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailability({ key, error: true });
      });
    return () => controller.abort();
  }, [url, key]);

  // A drag ends wherever the mouse is released, even outside the grid.
  useEffect(() => {
    const finishDrag = () =>
      setSelection((s) =>
        s?.phase === "dragging"
          ? {
              ...s,
              phase: s.current.slot === s.anchor.slot ? "picking" : "done",
            }
          : s,
      );
    window.addEventListener("pointerup", finishDrag);
    return () => window.removeEventListener("pointerup", finishDrag);
  }, []);

  const loaded = availability?.key === key ? availability : null;
  const busy = loaded && "busy" in loaded ? loaded.busy : null;
  const failed = loaded !== null && "error" in loaded;

  const statusOf = useCallback(
    (cell: Cell): CellStatus => {
      if (cell.date < firstDate || cell.date > lastDate) return "unavailable";
      const { start, end } = cellInterval(cell);
      if (!busy) return "loading";
      return busy.some((b) => start < b.end && b.start < end) ? "busy" : "free";
    },
    [busy, firstDate, lastDate],
  );

  const range = selection
    ? selectionToRange(selection.anchor, selection.current)
    : null;
  const isSelected = (cell: Cell) => {
    if (!range || cell.date !== selection?.anchor.date) return false;
    const { start, end } = cellInterval(cell);
    return start >= range.start && end <= range.end;
  };
  const settled = !!selection && selection.phase !== "dragging";
  const problems =
    range && busy && settled ? validateRange(range, busy, now) : [];
  // Live, so the tile warns while dragging over busy time.
  const rangeValid =
    !range || !busy || validateRange(range, busy, now).length === 0;
  const canBook = settled && busy !== null && problems.length === 0;

  // Remember the chosen time, so it survives leaving and closing the page.
  const savedStart = settled ? range?.start : undefined;
  const savedEnd = settled ? range?.end : undefined;
  useEffect(() => {
    if (!moving && savedStart !== undefined && savedEnd !== undefined) {
      saveRange({ start: savedStart, end: savedEnd });
    }
  }, [savedStart, savedEnd, moving]);

  function closePanel() {
    setPanelOpen(false);
    if (booked) {
      setBooked(false);
      setSelection(null);
    }
  }

  function goToWeek(start: string) {
    setWeekStart(start);
    const day = start === firstWeek ? firstDate : start;
    setActiveDay(day);
    setFocusCell({ date: day, slot: 0 });
  }

  /** Click, tap or Enter/Space: first the start, then (optionally) the end. */
  function pick(cell: Cell) {
    if (statusOf(cell) !== "free") return;
    setSelection((s) =>
      s?.phase === "picking" && s.anchor.date === cell.date
        ? { ...s, current: cell, phase: "done" }
        : { anchor: cell, current: cell, phase: "picking" },
    );
  }

  function handlePointerDown(event: PointerEvent, cell: Cell) {
    lastPointer.current = event.pointerType;
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    setFocusCell(cell);
    if (statusOf(cell) !== "free") return;
    setSelection((s) =>
      s?.phase === "picking" && s.anchor.date === cell.date
        ? { ...s, current: cell, phase: "done" }
        : { anchor: cell, current: cell, phase: "dragging" },
    );
  }

  function handlePointerEnter(cell: Cell) {
    setSelection((s) =>
      s?.phase === "dragging" && s.anchor.date === cell.date
        ? { ...s, current: cell }
        : s,
    );
  }

  function handleClick(event: MouseEvent, cell: Cell) {
    // Mouse presses are handled on pointerdown; keyboard clicks have detail 0.
    if (event.detail > 0 && lastPointer.current === "mouse") return;
    setFocusCell(cell);
    pick(cell);
  }

  function handleKeyDown(event: KeyboardEvent, cell: Cell) {
    const move = ARROWS[event.key];
    if (!move) return;
    event.preventDefault();
    const dayIndex = clamp(days.indexOf(cell.date) + move[0], 0, 6);
    const next = {
      date: days[dayIndex],
      slot: clamp(cell.slot + move[1], 0, SLOTS_PER_DAY - 1),
    };
    setFocusCell(next);
    setActiveDay(next.date);
    cellRefs.current.get(cellKey(next))?.focus();
  }

  let hint: string;
  if (!selection) {
    hint =
      "Zaznacz wolny czas: przeciągnij po kalendarzu albo wybierz początek i koniec.";
  } else if (selection.phase === "picking") {
    hint = "Kliknij godzinę zakończenia, żeby wydłużyć wynajem.";
  } else {
    hint = "";
  }

  return (
    <section aria-label="Kalendarz dostępności studia">
      {reschedule && (
        <p className="mb-6 rounded-xl border border-line-strong bg-surface p-5 text-paper">
          Zmieniasz termin rezerwacji:{" "}
          <span className="font-mono tracking-[0.05em]">{reschedule.term}</span>
          . Zaznacz nowy termin. Obecny jest pokazany jako wolny.
        </p>
      )}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          aria-label="Poprzedni tydzień"
          disabled={weekStart <= firstWeek}
          onClick={() => goToWeek(addDays(weekStart, -7))}
          className={navButtonClass}
        >
          ←
        </button>
        <p className="font-mono text-xs tracking-[0.3em] text-paper uppercase">
          {shortDate(weekStart)} – {shortDate(weekEnd)}.{weekEnd.slice(0, 4)}
        </p>
        <button
          type="button"
          aria-label="Następny tydzień"
          disabled={weekStart >= lastWeek}
          onClick={() => goToWeek(addDays(weekStart, 7))}
          className={navButtonClass}
        >
          →
        </button>
      </div>

      {/* Mobile shows one day at a time. */}
      <div className="mt-4 grid grid-cols-7 gap-1 tablet:hidden">
        {days.map((date, i) => (
          <button
            key={date}
            type="button"
            aria-pressed={date === activeDay}
            onClick={() => setActiveDay(date)}
            className={`flex cursor-pointer flex-col items-center rounded-[7px] border py-2 font-mono text-[10px] tracking-[0.1em] uppercase transition-colors ${
              date === activeDay
                ? "border-signal text-signal"
                : "border-line text-muted"
            }`}
          >
            <span>{WEEKDAYS_SHORT[i]}</span>
            <span>{shortDate(date)}</span>
          </button>
        ))}
      </div>

      {failed ? (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-line bg-surface p-8 text-center"
        >
          <p className="text-paper">Nie udało się pobrać dostępności.</p>
          <button
            type="button"
            onClick={() => setAttempt((n) => n + 1)}
            className="mt-4 inline-flex cursor-pointer items-center rounded-[7px] border border-line-strong px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-paper uppercase transition-colors hover:bg-white/5"
          >
            Spróbuj ponownie
          </button>
        </div>
      ) : (
        <div
          aria-busy={!busy}
          className="isolate mt-6 grid grid-cols-[3rem_minmax(0,1fr)] select-none tablet:grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]"
        >
          <div aria-hidden className="pt-10">
            {Array.from({ length: SLOTS_PER_DAY }, (_, slot) => (
              <div
                key={slot}
                className="relative h-5 font-mono text-[10px] text-faint tablet:h-4"
              >
                {slot % 4 === 0 && (
                  <span className={hourLabelClass}>{slotLabel(slot)}</span>
                )}
              </div>
            ))}
            {/* Closing time, at the grid's bottom line. */}
            <div className="relative font-mono text-[10px] text-faint">
              <span className={hourLabelClass}>{slotLabel(SLOTS_PER_DAY)}</span>
            </div>
          </div>

          {days.map((date, dayIndex) => {
            const unavailable = date < firstDate || date > lastDate;
            return (
              <div
                key={date}
                data-day={date}
                data-unavailable={unavailable || undefined}
                className={`${
                  date === activeDay ? "flex" : "hidden tablet:flex"
                } flex-col border-r border-l border-line border-r-line-strong ${
                  // Right frame: on the last day, and on mobile's single day.
                  dayIndex === 6 ? "" : "tablet:border-r-0"
                }`}
              >
                <p
                  className={`flex h-10 items-center justify-center border-t border-line-strong font-mono text-[10px] tracking-[0.2em] uppercase ${
                    date === today ? "text-paper" : "text-faint"
                  }`}
                >
                  {dayLabel(date, dayIndex)}
                </p>
                <div className="relative border-b border-line-strong">
                  {unavailable && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-0 top-px bottom-0 bg-paper/[0.07]"
                    />
                  )}
                  {Array.from({ length: SLOTS_PER_DAY }, (_, slot) => {
                    const cell = { date, slot };
                    const status = statusOf(cell);
                    const selected = isSelected(cell) && status === "free";
                    const focused =
                      focusCell.date === date && focusCell.slot === slot;
                    return (
                      <button
                        key={slot}
                        ref={(el) => {
                          if (el) cellRefs.current.set(cellKey(cell), el);
                          else cellRefs.current.delete(cellKey(cell));
                        }}
                        type="button"
                        tabIndex={focused ? 0 : -1}
                        aria-disabled={status !== "free"}
                        aria-label={`${dayLabel(date, dayIndex)}, ${slotLabel(
                          slot,
                        )}–${slotLabel(slot + 1)}, ${
                          selected ? "wybrane" : STATUS_WORDS[status]
                        }`}
                        onPointerDown={(e) => handlePointerDown(e, cell)}
                        onPointerEnter={() => handlePointerEnter(cell)}
                        onClick={(e) => handleClick(e, cell)}
                        onKeyDown={(e) => handleKeyDown(e, cell)}
                        className={`relative block h-5 w-full border-t outline-none focus-visible:z-20 focus-visible:ring-1 focus-visible:ring-paper tablet:h-4 ${gridLine(
                          slot,
                        )} ${cellClass(status, selected)}`}
                      />
                    );
                  })}
                  {!unavailable &&
                    busy &&
                    dayBusyTime(date, busy).map((interval) => (
                      <BusyTile key={interval.start} range={interval} />
                    ))}
                  {range && selection?.anchor.date === date && (
                    <SelectionTile range={range} valid={rangeValid} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="sticky bottom-0 z-10 mt-6 flex flex-col gap-4 border-t border-line bg-ink py-5 tablet:flex-row tablet:items-center tablet:justify-between">
        <div aria-live="polite" className="min-h-10 pl-12 tablet:pl-14">
          {range && (
            <p className="font-mono text-sm tracking-[0.1em] text-paper">
              {formatRange(range)}
            </p>
          )}
          {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
          {problems.map((problem) => (
            <p key={problem} className="mt-1 text-sm text-paper">
              {RANGE_PROBLEM_MESSAGES[problem]}
            </p>
          ))}
        </div>
        <button
          type="button"
          disabled={!canBook}
          onClick={() => {
            // Settle the selection: after "Zmień termin" a click starts anew.
            setSelection((s) => s && { ...s, phase: "done" });
            setPanelOpen(true);
          }}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-30"
        >
          Zarezerwuj termin
        </button>
      </div>

      <BookingPanel
        open={panelOpen}
        range={range}
        reschedule={reschedule}
        onClose={closePanel}
        onBooked={() => {
          // Show the new booking as busy; the panel keeps its thank-you.
          if (!moving) clearRange();
          setBooked(true);
          setAttempt((n) => n + 1);
        }}
      />
    </section>
  );
}

const DAY_MINUTES = BOOKING_RULES.openUntil - BOOKING_RULES.openFrom;

/**
 * A saved Rental Time as a settled selection, or null if it no longer fits
 * the grid: a day outside the bookable dates, or hours off the cells.
 * Busy Time is checked later, like for any selection.
 */
function rangeToSelection(
  range: Interval,
  firstDate: string,
  lastDate: string,
): Selection | null {
  const date = warsawDate(range.start);
  if (date < firstDate || date > lastDate) return null;
  if (warsawDate(range.end - 1) !== date) return null;
  const slotAt = (ms: number) =>
    (warsawMinutes(ms) - BOOKING_RULES.openFrom) / BOOKING_RULES.stepMinutes;
  const anchor = { date, slot: slotAt(range.start) };
  const current = { date, slot: slotAt(range.end) - 1 };
  if (
    !Number.isInteger(anchor.slot) ||
    !Number.isInteger(current.slot) ||
    anchor.slot < 0 ||
    current.slot >= SLOTS_PER_DAY
  ) {
    return null;
  }
  const rebuilt = selectionToRange(anchor, current);
  return rebuilt.start === range.start && rebuilt.end === range.end
    ? { anchor, current, phase: "done" }
    : null;
}

/** Busy Time within the opening hours of `date`. */
function dayBusyTime(date: string, busy: Interval[]): Interval[] {
  const open = warsawInstant(date, BOOKING_RULES.openFrom);
  const close = warsawInstant(date, BOOKING_RULES.openUntil);
  return busy
    .map((b) => ({
      start: Math.max(b.start, open),
      end: Math.min(b.end, close),
    }))
    .filter((b) => b.end > b.start);
}

/**
 * Position of a range within the day's cells, in % of their height, as CSS
 * variables; `tileClass` turns them into top and height with the same gap
 * to the grid lines on every side.
 */
function tileStyle({ start, end }: Interval) {
  const offset = (ms: number) =>
    ((warsawMinutes(ms) - BOOKING_RULES.openFrom) / DAY_MINUTES) * 100;
  const top = offset(start);
  return {
    "--tile-top": `${top}%`,
    "--tile-height": `${offset(end) - top}%`,
  } as CSSProperties;
}

/** 3px from the lines all round: the hour line above is 1px thick. */
const tileClass =
  "pointer-events-none absolute inset-x-[3px] top-[calc(var(--tile-top)_+_4px)] h-[calc(var(--tile-height)_-_7px)] flex flex-col items-center justify-center overflow-hidden rounded-[7px] px-2 text-center font-mono";

/** Busy Time of one day as a tile over the cells; who and why stay hidden. */
function BusyTile({ range }: { range: Interval }) {
  return (
    <div
      aria-hidden
      data-testid="busy-tile"
      style={tileStyle(range)}
      className={`${tileClass} z-5 bg-[#3d3d3b] text-xs tracking-[0.2em] text-paper`}
    >
      ZAJĘTE
    </div>
  );
}

/**
 * The chosen Rental Time as one tile laid over the day's cells. It lets
 * pointer events through, so the cells beneath keep handling selection, and
 * is hidden from screen readers, which hear the cells and the summary.
 */
function SelectionTile({ range, valid }: { range: Interval; valid: boolean }) {
  return (
    <div
      aria-hidden
      data-testid="selection-tile"
      style={tileStyle(range)}
      className={`${tileClass} z-10 gap-0.5 text-[11px] leading-tight tracking-[0.1em] motion-safe:transition-[top,height] motion-safe:duration-100 ${
        valid
          ? "bg-signal text-signal-ink"
          : "border border-dashed border-paper/60 bg-ink/70 text-paper"
      }`}
    >
      <span className="text-[10px] tracking-[0.2em] uppercase">
        Wybrany termin
      </span>
      <span className="font-bold">{formatHours(range)}</span>
      <span>{formatDuration(range)}</span>
    </div>
  );
}

/** Centred on its hour line, whatever the font's line height. */
const hourLabelClass =
  "absolute top-0 right-2 -translate-y-1/2 leading-none whitespace-nowrap";

const navButtonClass =
  "inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[7px] border border-line-strong font-mono text-paper transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-30";

/** Hour lines strongest, half hours fainter, quarters barely there. */
function gridLine(slot: number) {
  if (slot % 4 === 0) return "border-line-strong";
  return slot % 2 === 0 ? "border-line" : "border-line/40";
}

function cellClass(status: CellStatus, selected: boolean) {
  // Selection and Busy Time are drawn as tiles on top, unavailable days as
  // the column's background; the cells only handle input.
  if (selected) return "cursor-pointer";
  switch (status) {
    case "free":
      return "cursor-pointer hover:bg-white/5";
    case "busy":
    case "unavailable":
      return "cursor-not-allowed";
    case "loading":
      return "animate-pulse bg-white/[0.02]";
  }
}
