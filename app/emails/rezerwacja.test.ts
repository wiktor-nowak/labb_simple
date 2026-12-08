import { describe, expect, it } from "vitest";
import type { Rezerwacja } from "../lib/rezerwacja";
import { warsawInstant } from "../lib/warsawTime";
import { escapeHtml } from "./base";
import { clientBookingHtml } from "./rezerwacjaKlient";
import { studioBookingHtml } from "./rezerwacjaStudio";

const DATA: Rezerwacja = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer"],
  wiadomosc: "Sesja produktowa\nz dwiema modelkami",
  range: {
    start: warsawInstant("2027-01-15", 16 * 60 + 45),
    end: warsawInstant("2027-01-15", 18 * 60 + 45),
  },
};

const HOSTILE: Rezerwacja = {
  ...DATA,
  imie: '<script>alert("x")</script>',
  wiadomosc: "<img src=x onerror=alert(1)> & więcej",
};

describe("escapeHtml", () => {
  it("zamienia znaki specjalne HTML na encje", () => {
    expect(escapeHtml(`<a href="x">Tom & Jerry's</a>`)).toBe(
      "&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;",
    );
  });
});

const SITE = "https://labbstudio.pl";
const MAPS = "https://maps.app.goo.gl/T9YwaCZp82WUMUY27";

describe("wspólny wygląd maili", () => {
  it.each([
    ["do studia", studioBookingHtml(DATA, "https://calendar.google.com/e/1")],
    ["do klienta", clientBookingHtml(DATA)],
  ])(
    "mail %s ma logo na karcie, bez nagłówka i kropkowanych linii",
    (_, html) => {
      expect(html).toMatch(/^<!DOCTYPE html>/);
      expect(html).toContain('<html lang="pl"');
      expect(html).toContain(`src="${SITE}/images/LABB_Alpha_Small.png"`);
      expect(html).toContain('width="140"');
      // Logo wyśrodkowane w poziomie na karcie.
      expect(html).toMatch(/<img [^>]*LABB_Alpha_Small[^>]*margin:0 auto 24px/);
      expect(html).not.toContain("dotted");
    },
  );

  it.each([
    ["do studia", studioBookingHtml(DATA)],
    ["do klienta", clientBookingHtml(DATA)],
  ])(
    "mail %s ma w stopce przyciski: mapa, telefon, e-mail, strona",
    (_, html) => {
      expect(html).toContain(`href="${MAPS}"`);
      expect(html).toContain("1 Maja 24, 43-300 Bielsko-Biała");
      expect(html).toContain('href="tel:+48535520745"');
      expect(html).toContain("+48 535 520 745");
      expect(html).toContain('href="mailto:labbspace@gmail.com"');
      expect(html).toContain(`href="${SITE}"`);
    },
  );

  it.each([
    ["do studia", studioBookingHtml(DATA)],
    ["do klienta", clientBookingHtml(DATA)],
  ])("mail %s ma w stopce ikony jako emotikony, bez obrazków", (_, html) => {
    for (const icon of ["📍", "📞", "✉️", "🌐"]) {
      expect(html).toContain(icon);
    }
    expect(html).not.toContain("/images/email/icon-");
  });
});

describe("formatka maila do studia", () => {
  const html = studioBookingHtml(DATA, "https://calendar.google.com/e/1");

  it("pokazuje termin i dane klienta z linkami do kontaktu", () => {
    expect(html).toContain("pt 15.01, 16:45–18:45 (2 h)");
    expect(html).toContain("Anna");
    expect(html).toContain('href="mailto:anna@example.com"');
    expect(html).toContain('href="tel:+48535520745"');
    expect(html).toContain("Wynajem studia");
    expect(html).toContain("Przeszkolony oświetleniowiec");
    expect(html).not.toContain("Scenografia pod zamówienie");
  });

  it("nie ma zbędnych nagłówków sekcji ani zdania o zgłoszeniu ze strony", () => {
    expect(html).not.toContain(">Kontakt<");
    expect(html).not.toContain(">Zapytanie<");
    expect(html).not.toContain("Zgłoszenie ze strony");
  });

  it("zgodę na telefon pokazuje jako ✓ albo ✗", () => {
    expect(html).toContain("✓");
    const noCall = studioBookingHtml({ ...DATA, zgodaTelefon: false });
    expect(noCall).toContain("✗");
    expect(noCall).not.toContain("✓");
  });

  it("zachowuje podział wiadomości na linie", () => {
    expect(html).toContain("Sesja produktowa<br>z dwiema modelkami");
  });

  it("ma przycisk „Zarządzaj rezerwacją” do strony studia", () => {
    expect(html).toMatch(
      new RegExp(`href="${SITE}"[^>]*>Zarządzaj rezerwacją<`),
    );
  });

  it("ma przycisk do wydarzenia w kalendarzu, bez instrukcji zatwierdzania", () => {
    expect(html).toMatch(
      /href="https:\/\/calendar\.google\.com\/e\/1"[^>]*>Otwórz w kalendarzu</,
    );
    expect(html).not.toContain("Zatwierdzanie");
    expect(html).not.toContain("usuń [OCZEKUJE]");
  });

  it("bez linku do wydarzenia nie pokazuje przycisku kalendarza", () => {
    expect(studioBookingHtml(DATA)).not.toContain("Otwórz w kalendarzu");
  });

  it("nie wstawia linku do wydarzenia spoza https", () => {
    expect(studioBookingHtml(DATA, "javascript:alert(1)")).not.toContain(
      "javascript:",
    );
  });

  it("escapuje dane od klienta", () => {
    const hostile = studioBookingHtml(HOSTILE);
    expect(hostile).not.toContain("<script>");
    expect(hostile).not.toContain("<img src=x");
    expect(hostile).toContain("&lt;script&gt;");
    expect(hostile).toContain("&amp; więcej");
  });
});

describe("formatka maila do klienta", () => {
  const html = clientBookingHtml(DATA);

  it("dziękuje, podaje termin i informuje o oczekiwaniu na potwierdzenie", () => {
    expect(html).toContain("Anna");
    expect(html).toContain("pt 15.01, 16:45–18:45 (2 h)");
    expect(html).toContain("czeka na potwierdzenie");
  });

  it("ma przycisk „Zarządzaj swoją rezerwacją” do strony studia", () => {
    expect(html).toMatch(
      new RegExp(`href="${SITE}"[^>]*>Zarządzaj swoją rezerwacją<`),
    );
  });

  it("w podsumowaniu wymienia, co dostarczamy (z wynajmem), i wiadomość", () => {
    expect(html).toContain("Wynajem studia<br>Przeszkolony oświetleniowiec");
    expect(html).toContain("Wiadomość");
    expect(html).toContain("Sesja produktowa<br>z dwiema modelkami");
  });

  it("zaprasza do kontaktu i jest podpisany przez zespół LABB", () => {
    expect(html).toContain("doprecyzować");
    expect(html).toContain("Zespół LABB");
    expect(html).not.toContain("Jeśli chcesz coś zmienić");
  });

  it("escapuje dane od klienta", () => {
    const hostile = clientBookingHtml(HOSTILE);
    expect(hostile).not.toContain("<script>");
    expect(hostile).not.toContain("<img src=x");
    expect(hostile).toContain("&lt;script&gt;");
  });
});
