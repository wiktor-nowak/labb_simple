import type { Metadata } from "next";
import BookingCalendar from "../components/BookingCalendar";
import Footer from "../components/Footer";
import Header from "../components/Header";

export const metadata: Metadata = {
  title: "Kalendarz rezerwacji",
  description:
    "Sprawdź wolne terminy LABB Studio i zarezerwuj czas w studiu w Bielsku-Białej.",
  alternates: { canonical: "/kalendarz" },
  // Hidden until the booking form is ready (see docs/backlog/kalendarz-rezerwacji.md).
  robots: { index: false, follow: false },
};

// Each visit needs the current time: past hours can't be booked.
export const dynamic = "force-dynamic";

function serverNow() {
  return Date.now();
}

export default function KalendarzPage() {
  return (
    <div className="min-h-dvh bg-ink">
      <Header />

      <main className="mx-auto max-w-[1600px] px-6 py-16 tablet:px-10 tablet:py-20">
        <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
          Kalendarz
        </p>
        <h1 className="mt-3 font-sans text-3xl leading-[1.05] tracking-[-0.01em] text-paper tablet:text-5xl">
          Wybierz termin
        </h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted">
          Godziny wynajmu studia - od 8:00 do 22:00, na minimum godzinę.
        </p>

        <div className="mt-12">
          <BookingCalendar now={serverNow()} />
        </div>
      </main>

      <Footer />
    </div>
  );
}
