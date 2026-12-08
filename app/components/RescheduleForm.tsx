"use client";

import { useState } from "react";
import type { Interval } from "../lib/availability";
import type { LinkRole } from "../lib/bookingLink";
import { formatRange } from "../lib/bookingSelection";

/** A booking the client is moving, from their manage link. */
export type Reschedule = {
  /** The verified link's query (id, r, exp, sig). */
  query: string;
  /** Its current time, e.g. "pt 15.01, 16:45–18:45 (2 h)". */
  term: string;
  /** Its current day, "YYYY-MM-DD", where the calendar opens. */
  date: string;
  /** Who moves it: the client (it waits for approval again) or the studio. */
  role: LinkRole;
};

type Status =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "done"; message: string; manageUrl?: string }
  | { kind: "error"; message: string };

const primaryClass =
  "inline-flex cursor-pointer items-center justify-center rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";
const ghostClass =
  "inline-flex cursor-pointer items-center rounded-[7px] border border-line-strong px-4 py-2 font-mono text-xs font-bold tracking-[0.2em] text-paper uppercase transition-colors hover:bg-white/5";

/**
 * The booking panel's content when a client moves their booking: the old
 * and the new time, and the button that saves the change. The new time
 * waits for the studio's approval again.
 */
export default function RescheduleForm({
  reschedule,
  range,
  onChangeTerm,
  onBooked,
}: {
  reschedule: Reschedule;
  range: Interval;
  onChangeTerm: () => void;
  onBooked: () => void;
}) {
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  async function confirm() {
    setStatus({ kind: "sending" });
    try {
      const response = await fetch("/api/rezerwacja/zarzadzaj", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(new URLSearchParams(reschedule.query)),
          action: "reschedule",
          start: new Date(range.start).toISOString(),
          end: new Date(range.end).toISOString(),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        manageUrl?: string;
        error?: string;
      };
      if (!response.ok) {
        setStatus({
          kind: "error",
          message:
            data.error ?? "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
        });
        return;
      }
      setStatus({
        kind: "done",
        message: data.message ?? "Termin zmieniony.",
        manageUrl: data.manageUrl,
      });
      onBooked();
    } catch {
      setStatus({
        kind: "error",
        message: "Brak połączenia. Spróbuj ponownie za chwilę.",
      });
    }
  }

  if (status.kind === "done") {
    return (
      <div role="status" className="flex flex-col gap-4">
        <p className="font-sans text-xl text-paper">{status.message}</p>
        {status.manageUrl && (
          <a href={status.manageUrl} className={`${primaryClass} self-start`}>
            Przejdź do rezerwacji
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 rounded-xl border border-line p-5">
        <div>
          <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
            Obecny termin
          </p>
          <p className="mt-1 font-mono text-sm tracking-widest text-muted line-through">
            {reschedule.term}
          </p>
        </div>
        <div>
          <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
            Nowy termin
          </p>
          <p className="mt-1 font-mono text-sm tracking-widest text-paper">
            {formatRange(range)}
          </p>
        </div>
        <button
          type="button"
          onClick={onChangeTerm}
          className={`${ghostClass} self-start`}
        >
          Zmień termin
        </button>
      </div>

      <p className="text-sm leading-relaxed text-muted">
        {reschedule.role === "studio"
          ? "Po zmianie obecny termin się zwolni. Status rezerwacji się nie zmieni. Klient dostanie e-mail z nowym terminem."
          : "Po zmianie obecny termin się zwolni, a nowy będzie czekał na potwierdzenie studia. Wyślemy Ci e-mail z nowym linkiem do rezerwacji."}
      </p>

      <button
        type="button"
        disabled={status.kind === "sending"}
        onClick={confirm}
        className={`${primaryClass} self-start`}
      >
        Potwierdź zmianę terminu
      </button>

      {status.kind === "error" && (
        <p role="alert" className="text-sm text-paper">
          {status.message}
        </p>
      )}
    </div>
  );
}
