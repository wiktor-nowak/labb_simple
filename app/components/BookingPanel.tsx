"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Interval } from "../lib/availability";
import { formatRange } from "../lib/bookingSelection";

type BookingPanelProps = {
  open: boolean;
  range: Interval | null;
  onClose: () => void;
};

/**
 * Side panel that slides in from the right once a visitor picks a time on
 * the calendar. Holds the booking form from the next stage; for now it only
 * confirms the chosen time.
 */
export default function BookingPanel({
  open,
  range,
  onClose,
}: BookingPanelProps) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div
      data-testid="booking-panel-backdrop"
      className="fixed inset-0 z-100 flex justify-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-panel-title"
        onClick={(event) => event.stopPropagation()}
        className="styled-scrollbar relative flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-line bg-surface p-6 motion-safe:animate-panel-in tablet:p-10"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Zamknij"
          className="absolute top-4 right-4 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[7px] border border-line-strong text-paper transition-colors hover:bg-white/5 tablet:top-6 tablet:right-6"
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

        <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
          Rezerwacja
        </p>
        <h2
          id="booking-panel-title"
          className="mt-2 font-sans text-3xl leading-[1.1] tracking-[-0.01em] text-paper"
        >
          Rezerwacja terminu
        </h2>
        {range && (
          <p className="mt-6 font-mono text-sm tracking-[0.1em] text-paper">
            {formatRange(range)}
          </p>
        )}
      </div>
    </div>,
    document.body,
  );
}
