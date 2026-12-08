"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { Interval } from "../lib/availability";
import {
  clearDraft,
  loadDraft,
  saveDraft,
  type BookingDraft,
} from "../lib/bookingDraft";
import { formatRange } from "../lib/bookingSelection";
import {
  DOSTARCZAMY_OPTIONS,
  isValidPhone,
  PHONE_ERROR,
  POTRZEBY_OPTIONS,
  sanitizePhoneInput,
} from "../lib/wynajem";

const EMPTY: BookingDraft = {
  imie: "",
  email: "",
  telefon: "",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: [],
  wiadomosc: "",
};

const PHONE_TOOLTIP =
  "W przypadku braku zgody na kontakt telefoniczny, będziemy kontaktować się przy użyciu WhatsApp.";
const GENERIC_ERROR =
  "Coś poszło nie tak. Spróbuj ponownie lub napisz bezpośrednio na labbspace@gmail.com.";

const fieldClass =
  "w-full rounded-[7px] border border-line bg-[#0F0F0F] px-4 py-3 text-paper placeholder:text-faint focus:border-signal focus:outline-none focus:ring-2 focus:ring-signal/30";
const labelClass = "font-mono text-xs uppercase tracking-[0.2em] text-faint";
const linkClass = "text-signal underline underline-offset-2 hover:opacity-80";

type Status =
  | { kind: "idle" | "sending" }
  | { kind: "error"; message: string }
  | { kind: "success"; emailSent: boolean };

type RezerwacjaFormProps = {
  range: Interval;
  /** Back to the calendar to pick another time; the fields are kept. */
  onChangeTerm: () => void;
  /** The booking was saved; the calendar should show it as busy. */
  onBooked: () => void;
};

/**
 * The booking request for a time chosen on the calendar. Its fields mirror
 * the /wynajem form, without the preferred date, plus consent to the terms.
 * Unsent fields are kept in the browser for two days (bookingDraft).
 */
export default function RezerwacjaForm({
  range,
  onChangeTerm,
  onBooked,
}: RezerwacjaFormProps) {
  const [form, setForm] = useState<BookingDraft>(
    () => loadDraft(Date.now()) ?? EMPTY,
  );
  const [zgodaRegulamin, setZgodaRegulamin] = useState(false);
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    saveDraft(form, Date.now());
  }, [form]);

  const update = <K extends keyof BookingDraft>(
    key: K,
    value: BookingDraft[K],
  ) => setForm((previous) => ({ ...previous, [key]: value }));

  const toggleDostarczamy = (value: string) =>
    setForm((previous) => ({
      ...previous,
      dostarczamy: previous.dostarczamy.includes(value)
        ? previous.dostarczamy.filter((item) => item !== value)
        : [...previous.dostarczamy, value],
    }));

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus({ kind: "sending" });

    try {
      const response = await fetch("/api/rezerwacja", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          zgodaRegulamin,
          website,
          start: new Date(range.start).toISOString(),
          end: new Date(range.end).toISOString(),
        }),
      });
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        emailSent?: boolean;
      };

      if (!response.ok) {
        // 4xx explain what to change; anything else gets the fallback.
        const known = response.status < 500 && data.error;
        setStatus({ kind: "error", message: known || GENERIC_ERROR });
        return;
      }

      clearDraft();
      setStatus({ kind: "success", emailSent: data.emailSent !== false });
      onBooked();
    } catch (error) {
      console.error("Błąd wysyłki formularza rezerwacji:", error);
      setStatus({ kind: "error", message: GENERIC_ERROR });
    }
  };

  if (status.kind === "success") {
    return (
      <div className="flex flex-col gap-4" role="status">
        <p className="font-sans text-xl text-paper">
          Dziękujemy! Zgłoszenie zostało przyjęte.
        </p>
        <p className="text-base leading-relaxed text-muted">
          Termin {formatRange(range)} jest wstępnie zablokowany i czeka na
          potwierdzenie. Odezwiemy się wkrótce, zwykle w ciągu 24 godzin.
        </p>
        <p className="text-base leading-relaxed text-muted">
          {status.emailSent
            ? `Podsumowanie wysłaliśmy na ${form.email}.`
            : "Rezerwacja jest zapisana, ale nie udało się wysłać maila z potwierdzeniem. Skontaktujemy się z Tobą."}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[7px] border border-line px-4 py-3">
        <div>
          <p className={labelClass}>Termin</p>
          <p className="mt-1 font-mono text-sm tracking-widest text-paper">
            {formatRange(range)}
          </p>
        </div>
        <button
          type="button"
          onClick={onChangeTerm}
          className="inline-flex cursor-pointer items-center rounded-[7px] border border-line-strong px-4 py-2 font-mono text-xs font-bold tracking-[0.2em] text-paper uppercase transition-colors hover:bg-white/5"
        >
          Zmień termin
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="rez-imie" className={labelClass}>
          Imię
        </label>
        <input
          id="rez-imie"
          type="text"
          required
          maxLength={100}
          autoComplete="given-name"
          value={form.imie}
          onChange={(event) => update("imie", event.target.value)}
          className={fieldClass}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="rez-email" className={labelClass}>
          E-mail
        </label>
        <input
          id="rez-email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={form.email}
          onChange={(event) => update("email", event.target.value)}
          className={fieldClass}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="rez-telefon" className={labelClass}>
          Telefon
        </label>
        <input
          id="rez-telefon"
          type="tel"
          required
          autoComplete="tel"
          inputMode="tel"
          maxLength={24}
          value={form.telefon}
          onChange={(event) => {
            const value = sanitizePhoneInput(event.target.value);
            update("telefon", value);
            event.target.setCustomValidity(
              value && !isValidPhone(value) ? PHONE_ERROR : "",
            );
          }}
          onInvalid={(event) => {
            if (event.currentTarget.validity.valueMissing) {
              event.currentTarget.setCustomValidity("Podaj numer telefonu.");
            }
          }}
          className={fieldClass}
        />
        <div className="flex items-center gap-2">
          <label
            htmlFor="rez-zgodaTelefon"
            className="flex cursor-pointer items-center gap-3 text-sm text-paper"
          >
            <input
              id="rez-zgodaTelefon"
              type="checkbox"
              checked={form.zgodaTelefon}
              onChange={(event) => update("zgodaTelefon", event.target.checked)}
              className="h-4 w-4 cursor-pointer accent-signal"
            />
            Zezwalam na kontakt telefoniczny
          </label>
          <span className="group relative inline-flex">
            <button
              type="button"
              aria-label="Więcej informacji"
              aria-describedby="rez-zgodaTelefon-tooltip"
              className="inline-flex h-5 w-5 cursor-help items-center justify-center rounded-full text-faint transition-colors hover:text-paper focus-visible:text-paper focus-visible:outline-none"
            >
              <svg
                aria-hidden
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <circle cx="12" cy="12" r="9" />
                <path d="M12 11v5" strokeLinecap="round" />
                <circle cx="12" cy="8" r="0.6" fill="currentColor" />
              </svg>
            </button>
            <span
              id="rez-zgodaTelefon-tooltip"
              role="tooltip"
              className="pointer-events-none invisible absolute bottom-full left-1/2 z-10 mb-2 w-64 -translate-x-1/2 rounded-[7px] border border-line-strong bg-surface px-3 py-2 text-xs leading-relaxed text-muted opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
            >
              {PHONE_TOOLTIP}
            </span>
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="rez-potrzeba" className={labelClass}>
          Czego potrzebujesz?
        </label>
        <div className="relative">
          <select
            id="rez-potrzeba"
            value={form.potrzeba}
            onChange={(event) => update("potrzeba", event.target.value)}
            className={`${fieldClass} appearance-none pr-10`}
          >
            {POTRZEBY_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 right-4 h-4 w-4 -translate-y-1/2 text-faint"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              d="M6 9l6 6 6-6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className={labelClass}>Co dostarczamy?</span>
        <div className="flex flex-col gap-2">
          {DOSTARCZAMY_OPTIONS.map((option) => (
            <label
              key={option.value}
              htmlFor={`rez-dostarczamy-${option.value}`}
              className="flex cursor-pointer items-center gap-3 rounded-[7px] border border-line bg-[#0F0F0F] px-4 py-3 text-paper"
            >
              <input
                id={`rez-dostarczamy-${option.value}`}
                type="checkbox"
                checked={form.dostarczamy.includes(option.value)}
                onChange={() => toggleDostarczamy(option.value)}
                className="h-4 w-4 cursor-pointer accent-signal"
              />
              <span className="font-sans">{option.label}</span>
            </label>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="rez-wiadomosc" className={labelClass}>
          Wiadomość
        </label>
        <textarea
          id="rez-wiadomosc"
          rows={4}
          maxLength={3000}
          value={form.wiadomosc}
          onChange={(event) => update("wiadomosc", event.target.value)}
          className={`${fieldClass} resize-none`}
        />
      </div>

      {/* Honeypot: hidden from people and screen readers, bots fill it in. */}
      <div aria-hidden className="sr-only">
        <label htmlFor="rez-website">Strona internetowa</label>
        <input
          id="rez-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => setWebsite(event.target.value)}
        />
      </div>

      <label
        htmlFor="rez-zgodaRegulamin"
        className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-paper"
      >
        <input
          id="rez-zgodaRegulamin"
          type="checkbox"
          required
          checked={zgodaRegulamin}
          onChange={(event) => setZgodaRegulamin(event.target.checked)}
          className="mt-1 h-4 w-4 shrink-0 cursor-pointer accent-signal"
        />
        <span>
          Akceptuję{" "}
          <Link
            href="/regulamin-wynajmu"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            regulamin wynajmu
          </Link>{" "}
          i{" "}
          <Link
            href="/polityka-prywatnosci"
            target="_blank"
            rel="noopener noreferrer"
            className={linkClass}
          >
            politykę prywatności
          </Link>
          .
        </span>
      </label>

      <button
        type="submit"
        disabled={status.kind === "sending"}
        className="mt-2 inline-flex cursor-pointer items-center justify-center self-start rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {status.kind === "sending" ? "Wysyłanie…" : "Wyślij rezerwację"}
      </button>

      {status.kind === "error" && (
        <p role="alert" className="text-sm text-paper">
          {status.message}
        </p>
      )}
    </form>
  );
}
