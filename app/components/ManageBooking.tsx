"use client";

import Link from "next/link";
import { useState } from "react";
import type { BookingAction } from "../lib/bookingActions";
import { STUDIO_PHONE } from "../lib/contact";
import type { ManageView } from "../lib/manageView";

type OkView = Extract<ManageView, { kind: "ok" }>;

/** Actions that can't be undone ask once more before they are sent. */
const CONFIRM: Partial<Record<BookingAction, string>> = {
  reject: "Tak, odrzuć",
  cancel: "Tak, odwołaj",
};

const LABELS: Record<BookingAction, string> = {
  approve: "Zatwierdź",
  reject: "Odrzuć",
  cancel: "Odwołaj rezerwację",
  reschedule: "Zmień termin",
};

type Result = { ok: boolean; message: string } | null;

const primaryClass =
  "inline-flex cursor-pointer items-center justify-center rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60";
const ghostClass =
  "inline-flex cursor-pointer items-center justify-center rounded-[7px] border border-line-strong px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-paper uppercase transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-60";

const telHref = `tel:${STUDIO_PHONE.replace(/[^\d+]/g, "")}`;

/**
 * One booking as its manage link shows it: its time, status and details,
 * and the buttons the link's role may use. The studio approves, rejects or
 * cancels; the client cancels or goes to the calendar to pick a new time.
 */
export default function ManageBooking({ view }: { view: OkView }) {
  const [confirming, setConfirming] = useState<BookingAction | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result>(null);

  async function run(action: BookingAction) {
    setSending(true);
    setResult(null);
    try {
      const response = await fetch("/api/rezerwacja/zarzadzaj", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(new URLSearchParams(view.query)),
          action,
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        message?: string;
        error?: string;
      };
      setResult(
        response.ok
          ? { ok: true, message: data.message ?? "Gotowe." }
          : {
              ok: false,
              message:
                data.error ?? "Coś poszło nie tak. Spróbuj ponownie za chwilę.",
            },
      );
    } catch {
      setResult({
        ok: false,
        message: "Brak połączenia. Spróbuj ponownie za chwilę.",
      });
    } finally {
      setSending(false);
      setConfirming(null);
    }
  }

  const done = result?.ok === true;
  const isClient = view.role === "klient";

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
            Rezerwacja
          </p>
          <span
            className={`rounded-[7px] border px-2 py-1 font-mono text-[10px] tracking-[0.2em] uppercase ${
              view.status === "confirmed"
                ? "border-paper/40 text-paper"
                : "border-line-strong text-muted"
            }`}
          >
            {view.status === "confirmed"
              ? "Zatwierdzona"
              : "Oczekuje na zatwierdzenie"}
          </span>
        </div>
        <h1 className="mt-3 font-sans text-3xl leading-[1.05] tracking-[-0.01em] text-paper tablet:text-5xl">
          {isClient ? "Twoja rezerwacja" : view.name}
        </h1>
      </div>

      <div className="rounded-xl border border-line-strong bg-surface p-6">
        <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
          Termin
        </p>
        <p className="mt-2 font-mono text-lg tracking-[0.05em] text-paper">
          {view.term}
        </p>
      </div>

      {view.details.length > 0 && (
        <dl className="grid grid-cols-1 border-b border-line tablet:grid-cols-[14rem_1fr]">
          {view.details.map((d) => (
            <div key={d.label} className="contents">
              <dt className="border-t border-line pt-3 font-mono text-xs tracking-[0.2em] text-faint uppercase tablet:py-3">
                {d.label}
              </dt>
              <dd className="pb-3 text-paper tablet:border-t tablet:border-line tablet:py-3">
                {d.href ? (
                  <a href={d.href} className="text-signal underline">
                    {d.value}
                  </a>
                ) : (
                  d.value
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}

      {result && (
        <p
          role={result.ok ? "status" : "alert"}
          className="text-base text-paper"
        >
          {result.message}
        </p>
      )}

      {!done && view.actions.length > 0 && (
        <div className="flex flex-col gap-4">
          {confirming ? (
            <div className="flex flex-col gap-4 rounded-xl border border-line-strong p-6">
              <p className="text-paper">
                Na pewno? Tej zmiany nie da się cofnąć.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => run(confirming)}
                  className={primaryClass}
                >
                  {CONFIRM[confirming]}
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setConfirming(null)}
                  className={ghostClass}
                >
                  Nie, wróć
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3">
              {view.actions.map((action) =>
                action === "reschedule" ? (
                  <Link
                    key={action}
                    href={`/kalendarz?${view.query}`}
                    className={isClient ? primaryClass : ghostClass}
                  >
                    {LABELS[action]}
                  </Link>
                ) : (
                  <button
                    key={action}
                    type="button"
                    disabled={sending}
                    onClick={() =>
                      CONFIRM[action] ? setConfirming(action) : run(action)
                    }
                    className={action === "approve" ? primaryClass : ghostClass}
                  >
                    {LABELS[action]}
                  </button>
                ),
              )}
            </div>
          )}
          {isClient && (
            <p className="text-sm text-muted">
              Odwołać rezerwację albo zmienić termin możesz do {view.deadline}.
            </p>
          )}
        </div>
      )}

      {isClient && view.actions.length === 0 && !done && (
        <p className="text-muted">
          Termin zmian minął (do {view.deadline}). Jeśli musisz coś zmienić,
          zadzwoń do nas:{" "}
          <a href={telHref} className="text-signal underline">
            {STUDIO_PHONE}
          </a>
          .
        </p>
      )}
    </div>
  );
}
