import { describe, expect, it } from "vitest";
import type { BookingRecord } from "../lib/bookingEvent";
import { warsawInstant } from "../lib/warsawTime";
import {
  approvedClientMail,
  cancelledByClientMail,
  cancelledByClientStudioMail,
  cancelledByStudioMail,
  rejectedClientMail,
  rescheduledByStudioMail,
  rescheduledClientMail,
  rescheduledStudioMail,
} from "./powiadomienia";

const BOOKING: BookingRecord = {
  id: "evt1",
  status: "pending",
  range: {
    start: warsawInstant("2027-01-15", 16 * 60 + 45),
    end: warsawInstant("2027-01-15", 18 * 60 + 45),
  },
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer"],
};
const TERM = "pt 15.01, 16:45–18:45 (2 h)";
const OLD = {
  start: warsawInstant("2027-01-12", 10 * 60),
  end: warsawInstant("2027-01-12", 12 * 60),
};
const OLD_TERM = "wt 12.01, 10:00–12:00 (2 h)";
const MANAGE = "https://labbstudio.pl/rezerwacja/zarzadzaj?id=evt1&r=klient";
const MANAGE_HTML = MANAGE.replace(/&/g, "&amp;");
const HOSTILE = { ...BOOKING, imie: "<b>Anna</b>" };

describe("mail do klienta: rezerwacja zatwierdzona", () => {
  const mail = approvedClientMail(BOOKING, MANAGE);

  it("potwierdza termin i prowadzi do zarządzania i dojazdu", () => {
    expect(mail.subject).toBe("LABB Studio: rezerwacja potwierdzona");
    expect(mail.html).toContain(TERM);
    expect(mail.html).toContain(`href="${MANAGE_HTML}"`);
    expect(mail.html).toContain('href="https://labbstudio.pl/jak-dotrzec"');
    expect(mail.text).toContain(MANAGE);
    expect(mail.text).toContain("https://labbstudio.pl/jak-dotrzec");
  });

  it("podaje, do kiedy można odwołać albo zmienić termin", () => {
    expect(mail.html).toContain("śr 13.01");
    expect(mail.text).toContain("śr 13.01");
  });
});

describe("mail do klienta: rezerwacja odrzucona", () => {
  const mail = rejectedClientMail(BOOKING);

  it("informuje o odrzuceniu i zaprasza do wyboru innego terminu", () => {
    expect(mail.subject).toBe("LABB Studio: nie możemy przyjąć rezerwacji");
    expect(mail.html).toContain(TERM);
    expect(mail.html).toContain('href="https://labbstudio.pl/kalendarz"');
    expect(mail.html).toContain("Wybierz inny termin");
  });
});

describe("mail do klienta: studio odwołało rezerwację", () => {
  it("informuje o odwołaniu i prosi o kontakt", () => {
    const mail = cancelledByStudioMail(BOOKING);
    expect(mail.subject).toBe("LABB Studio: rezerwacja odwołana");
    expect(mail.html).toContain(TERM);
    expect(mail.html).toContain("odpowiedz na tę wiadomość");
  });
});

describe("odwołanie przez klienta", () => {
  it("klient dostaje potwierdzenie i link do kalendarza", () => {
    const mail = cancelledByClientMail(BOOKING);
    expect(mail.subject).toBe("LABB Studio: odwołanie rezerwacji");
    expect(mail.html).toContain(TERM);
    expect(mail.html).toContain('href="https://labbstudio.pl/kalendarz"');
  });

  it("studio dostaje informację, że termin jest wolny", () => {
    const mail = cancelledByClientStudioMail(BOOKING);
    expect(mail.subject).toBe(
      `Rezerwacja odwołana przez klienta: Anna, ${TERM}`,
    );
    expect(mail.html).toContain("Termin jest już wolny");
    expect(mail.html).toContain('href="mailto:anna@example.com"');
  });
});

describe("zmiana terminu przez klienta", () => {
  it("klient dostaje nowy i poprzedni termin oraz link do zarządzania", () => {
    const mail = rescheduledClientMail(BOOKING, OLD, MANAGE);
    expect(mail.subject).toBe("LABB Studio: zmiana terminu rezerwacji");
    expect(mail.html).toContain(TERM);
    expect(mail.html).toContain(OLD_TERM);
    expect(mail.html).toContain("czeka na potwierdzenie");
    expect(mail.html).toContain(`href="${MANAGE_HTML}"`);
  });

  it("studio dostaje prośbę o zatwierdzenie nowego terminu", () => {
    const studioLink = MANAGE.replace("klient", "studio");
    const mail = rescheduledStudioMail(
      BOOKING,
      OLD,
      studioLink,
      "https://cal/e/1",
    );
    expect(mail.subject).toBe(`Zmiana terminu (oczekuje): Anna, ${TERM}`);
    expect(mail.html).toContain(OLD_TERM);
    expect(mail.html).toContain(`href="${studioLink.replace(/&/g, "&amp;")}"`);
    expect(mail.html).toContain('href="https://cal/e/1"');
    expect(mail.text).toContain(studioLink);
  });
});

describe("zmiana terminu przez studio", () => {
  it("zatwierdzona: klient dostaje nowy termin jako potwierdzony", () => {
    const mail = rescheduledByStudioMail(
      { ...BOOKING, status: "confirmed" },
      OLD,
      MANAGE,
    );
    expect(mail.subject).toBe("LABB Studio: zmiana terminu rezerwacji");
    expect(mail.html).toContain("zmieniliśmy termin");
    expect(mail.html).toContain(TERM);
    expect(mail.html).toContain(OLD_TERM);
    expect(mail.html).toContain("potwierdzony");
    expect(mail.html).toContain(`href="${MANAGE_HTML}"`);
  });

  it("oczekująca: nowy termin czeka na potwierdzenie", () => {
    const mail = rescheduledByStudioMail(BOOKING, OLD, MANAGE);
    expect(mail.html).toContain("czeka na potwierdzenie");
  });
});

describe("bezpieczeństwo", () => {
  it.each([
    ["zatwierdzenie", approvedClientMail(HOSTILE, MANAGE)],
    ["odrzucenie", rejectedClientMail(HOSTILE)],
    ["odwołanie przez studio", cancelledByStudioMail(HOSTILE)],
    ["odwołanie przez klienta", cancelledByClientMail(HOSTILE)],
    ["odwołanie (studio)", cancelledByClientStudioMail(HOSTILE)],
    ["zmiana (klient)", rescheduledClientMail(HOSTILE, OLD, MANAGE)],
    ["zmiana (studio)", rescheduledStudioMail(HOSTILE, OLD, MANAGE)],
    ["zmiana przez studio", rescheduledByStudioMail(HOSTILE, OLD, MANAGE)],
  ])("escapuje imię klienta w mailu: %s", (_, mail) => {
    expect(mail.html).not.toContain("<b>Anna</b>");
    expect(mail.html).toMatch(/^<!DOCTYPE html>/);
  });
});
