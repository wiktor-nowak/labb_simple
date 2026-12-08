import type { Metadata } from "next";
import Link from "next/link";
import Footer from "../../components/Footer";
import Header from "../../components/Header";
import ManageBooking from "../../components/ManageBooking";
import { CONTACT_EMAIL, STUDIO_PHONE } from "../../lib/contact";
import { loadManageView } from "../../lib/manageView";

export const metadata: Metadata = {
  title: "Zarządzanie rezerwacją",
  robots: { index: false, follow: false },
};

// Each visit reads the booking as it is now.
export const dynamic = "force-dynamic";

function serverNow() {
  return Date.now();
}

const MESSAGES = {
  invalid: {
    title: "Link jest nieprawidłowy albo wygasł",
    body: "Link do zarządzania rezerwacją działa do jej końca. Jeśli potrzebujesz pomocy, napisz albo zadzwoń do nas.",
  },
  gone: {
    title: "Rezerwacja nie istnieje",
    body: "Ta rezerwacja została usunięta, odrzucona albo odwołana. Możesz wybrać nowy termin w kalendarzu.",
  },
  error: {
    title: "Nie udało się wczytać rezerwacji",
    body: "Nie mogliśmy połączyć się z kalendarzem. Odśwież stronę za chwilę.",
  },
};

export default async function ZarzadzajPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = await loadManageView(await searchParams, serverNow());

  return (
    <div className="min-h-dvh bg-ink">
      <Header />

      <main className="mx-auto max-w-3xl px-6 py-16 tablet:px-10 tablet:py-20">
        {view.kind === "ok" ? (
          <ManageBooking view={view} />
        ) : (
          <div className="flex flex-col gap-6">
            <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
              Rezerwacja
            </p>
            <h1 className="font-sans text-3xl leading-[1.05] tracking-[-0.01em] text-paper tablet:text-5xl">
              {MESSAGES[view.kind].title}
            </h1>
            <p className="max-w-2xl text-base leading-relaxed text-muted">
              {MESSAGES[view.kind].body}
            </p>
            <p className="text-base text-muted">
              {STUDIO_PHONE} · {CONTACT_EMAIL}
            </p>
            <Link
              href="/kalendarz"
              className="inline-flex cursor-pointer items-center justify-center self-start rounded-[7px] bg-signal px-6 py-3 font-mono text-xs font-bold tracking-[0.2em] text-signal-ink uppercase transition-opacity hover:opacity-90"
            >
              Przejdź do kalendarza
            </Link>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
