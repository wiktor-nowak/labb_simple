import type { Metadata } from "next";
import BookingCalendar from "../components/BookingCalendar";
import Footer from "../components/Footer";
import Header from "../components/Header";
import { loadReschedule } from "../lib/manageView";

export const metadata: Metadata = {
  title: "Kalendarz rezerwacji",
  description:
    "Sprawdź wolne terminy LABB Studio i zarezerwuj czas w studiu w Bielsku-Białej.",
  alternates: { canonical: "/kalendarz" },
};

// Each visit needs the current time: past hours can't be booked.
export const dynamic = "force-dynamic";

function serverNow() {
  return Date.now();
}

export default async function KalendarzPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const now = serverNow();
  // A client's manage link turns the page into moving their booking.
  const moving = await loadReschedule(await searchParams, now);

  return (
    <div className="min-h-dvh bg-ink">
      <Header />

      <main className="mx-auto max-w-[1600px] px-6 py-16 tablet:px-10 tablet:py-20">
        <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
          Kalendarz
        </p>
        <h1 className="mt-3 font-sans text-3xl leading-[1.05] tracking-[-0.01em] text-paper tablet:text-5xl">
          {moving.kind === "ok" ? "Zmień termin" : "Wybierz termin"}
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
          Godziny wynajmu studia - od 8:00 do 22:00, na minimum godzinę.
        </p>

        {moving.kind === "refused" && (
          <p
            role="alert"
            className="mt-8 max-w-2xl rounded-xl border border-line-strong bg-surface p-5 text-paper"
          >
            {moving.message} Możesz zarezerwować nowy termin poniżej.
          </p>
        )}

        <div className="mt-12">
          <BookingCalendar
            now={now}
            reschedule={moving.kind === "ok" ? moving.reschedule : undefined}
          />
        </div>
      </main>

      <Footer />
    </div>
  );
}
