"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Interval } from "../lib/availability";
import RescheduleForm, { type Reschedule } from "./RescheduleForm";
import RezerwacjaForm from "./RezerwacjaForm";

type BookingPanelProps = {
  open: boolean;
  range: Interval | null;
  /** Set when a client moves their booking instead of making a new one. */
  reschedule?: Reschedule;
  onClose: () => void;
  /** The booking was saved. */
  onBooked: () => void;
};

/**
 * Side panel that slides in from the right once a visitor picks a time on
 * the calendar, with the booking form for that time. "Zmień termin" just
 * closes it: the form keeps its fields as a draft.
 */
export default function BookingPanel({
  open,
  range,
  reschedule,
  onClose,
  onBooked,
}: BookingPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // Latest onClose without re-running the effect below: re-running it would
  // move focus back to "Zamknij" while the visitor types in the form.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current();
      if (event.key === "Tab") keepFocusInside(event);
    };

    // Modal: Tab and Shift+Tab cycle within the panel.
    const keepFocusInside = (event: KeyboardEvent) => {
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]):not([tabindex="-1"]), select, textarea, [tabindex="0"]',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      data-testid="booking-panel-backdrop"
      className="fixed inset-0 z-100 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
      onWheel={(event) => {
        // After opening, the pointer is often still over the backdrop (where
        // the calendar's button was), and the page beneath can't scroll: let
        // the wheel scroll the panel instead.
        if (event.target !== event.currentTarget) return;
        const panel = scrollRef.current;
        if (!panel) return;
        const unit =
          event.deltaMode === 1
            ? 16
            : event.deltaMode === 2
              ? panel.clientHeight
              : 1;
        panel.scrollBy({ top: event.deltaY * unit });
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-panel-title"
        onClick={(event) => event.stopPropagation()}
        className="relative h-full w-full max-w-xl border-l border-line bg-surface motion-safe:animate-panel-in"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Zamknij"
          className="absolute top-4 right-4 z-10 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[7px] border border-line-strong bg-surface text-paper transition-colors hover:bg-white/5 tablet:top-6 tablet:right-6"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d="M5 5l14 14M19 5L5 19" strokeLinecap="round" />
          </svg>
        </button>

        {/* Scrolls inside the sliding panel, not on it: Chrome can lose
            wheel scrolling on an element that is itself being animated. */}
        <div
          ref={scrollRef}
          data-testid="booking-panel-scroll"
          className="styled-scrollbar flex h-full flex-col overflow-y-auto overscroll-contain p-6 tablet:p-10"
        >
          <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
            Rezerwacja
          </p>
          <h2
            id="booking-panel-title"
            className="mt-2 pr-12 font-sans text-3xl leading-[1.1] tracking-[-0.01em] text-paper"
          >
            {reschedule ? "Zmiana terminu" : "Rezerwacja terminu"}
          </h2>
          {range && (
            <div className="mt-8">
              {reschedule ? (
                <RescheduleForm
                  reschedule={reschedule}
                  range={range}
                  onChangeTerm={onClose}
                  onBooked={onBooked}
                />
              ) : (
                <RezerwacjaForm
                  range={range}
                  onChangeTerm={onClose}
                  onBooked={onBooked}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
