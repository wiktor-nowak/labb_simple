import type { Metadata } from "next";
import Footer from "../components/Footer";
import Header from "../components/Header";
import WynajemForm from "../components/WynajemForm";
import WynajemInfoPanel from "../components/WynajemInfoPanel";

export const metadata: Metadata = {
  title: "Wynajem studia",
  description:
    "Zarezerwuj wynajem studia, sprzętu lub realizację wideo w LABB Studio — wypełnij formularz, odpowiadamy w ciągu 24 godzin.",
  alternates: { canonical: "/wynajem" },
};

export default function WynajemPage() {
  return (
    <div className="min-h-dvh bg-ink">
      <Header />

      <main className="mx-auto max-w-[1600px] px-6 py-16 tablet:px-10 tablet:py-20">
        <p className="font-mono text-xs tracking-[0.3em] text-faint uppercase">
          Wynajem
        </p>
        <h1 className="mt-3 max-w-full font-sans text-3xl leading-[1.05] tracking-[-0.01em] text-paper tablet:text-5xl">
          Napisz, co chcesz zrealizować
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted">
          U nas wynajmiesz przestrzeń, dobierzesz sprzęt odpowiedni do Twoich
          potrzeb, a nawet zlecisz naszemu zespołowi realizację wideo.
          <br />
          Napisz — odpowiadamy w ciągu 24 godzin.
        </p>

        <div className="mt-12 grid grid-cols-1 items-start gap-10 desktop:grid-cols-[3fr_2fr]">
          <WynajemForm />
          <WynajemInfoPanel />
        </div>
      </main>

      <Footer />
    </div>
  );
}
