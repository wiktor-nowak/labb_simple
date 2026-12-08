import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  listEvents,
  getEvent,
  patchEvent,
  deleteEvent,
  sendMail,
  createTransport,
  clearCache,
} = vi.hoisted(() => {
  const sendMail = vi.fn();
  return {
    listEvents: vi.fn(),
    getEvent: vi.fn(),
    patchEvent: vi.fn(),
    deleteEvent: vi.fn(),
    sendMail,
    createTransport: vi.fn(() => ({ sendMail })),
    clearCache: vi.fn(),
  };
});

vi.mock("../../../lib/googleCalendar", () => ({
  listEvents,
  getEvent,
  patchEvent,
  deleteEvent,
}));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
vi.mock("../../../lib/busyTime", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../lib/busyTime")>()),
  clearBusyTimeCache: clearCache,
}));

import { linkParams, type LinkRole } from "../../../lib/bookingLink";
import { buildPendingEvent, type Rezerwacja } from "../../../lib/rezerwacja";
import { warsawInstant } from "../../../lib/warsawTime";
import { POST } from "./route";

const SECRET = "s".repeat(32);
const NOW = "2027-01-13T09:00:00Z"; // środa: limit zmian dla piątku 15.01
const RANGE = {
  start: warsawInstant("2027-01-15", 16 * 60 + 45),
  end: warsawInstant("2027-01-15", 18 * 60 + 45),
};
const DATA: Rezerwacja = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: [],
  wiadomosc: "",
  range: RANGE,
};

function event(status: "pending" | "confirmed" = "pending") {
  const e = JSON.parse(JSON.stringify(buildPendingEvent(DATA)));
  e.id = "evt1";
  e.htmlLink = "https://cal/e/1";
  e.extendedProperties.private.labbStatus = status;
  return e;
}

function link(role: LinkRole, exp = RANGE.end) {
  return Object.fromEntries(
    new URLSearchParams(linkParams({ id: "evt1", role, exp }, SECRET)),
  );
}

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/rezerwacja/zarzadzaj", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const act = (role: LinkRole, action: string, extra: object = {}) =>
  post({ ...link(role), action, ...extra });

const mails = () => sendMail.mock.calls.map((c) => c[0]);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  vi.stubEnv("BOOKING_SECRET", SECRET);
  vi.stubEnv("SITE_URL", "https://labbstudio.pl");
  vi.stubEnv("GMAIL_USER", "studio@example.com");
  vi.stubEnv("GMAIL_APP_PASSWORD", "app-pass");
  listEvents.mockReset().mockResolvedValue([]);
  getEvent.mockReset().mockResolvedValue(event());
  patchEvent
    .mockReset()
    .mockResolvedValue({ id: "evt1", htmlLink: "https://cal/e/1" });
  deleteEvent.mockReset().mockResolvedValue(undefined);
  sendMail.mockReset().mockResolvedValue({});
  clearCache.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/rezerwacja/zarzadzaj: link", () => {
  it("odrzuca zmieniony podpis (403) bez czytania kalendarza", async () => {
    const response = await post({
      ...link("studio"),
      sig: "0".repeat(64),
      action: "approve",
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Link jest nieprawidłowy albo wygasł.",
    });
    expect(getEvent).not.toHaveBeenCalled();
  });

  it("odrzuca wygasły link (403)", async () => {
    vi.setSystemTime(new Date(RANGE.end));
    expect((await act("studio", "approve")).status).toBe(403);
  });

  it("odrzuca nieznaną akcję (400)", async () => {
    expect((await act("studio", "delete-all")).status).toBe(400);
  });

  it("gdy wydarzenia już nie ma, mówi o tym bez błędu serwera (410)", async () => {
    getEvent.mockResolvedValue(null);

    const response = await act("studio", "approve");

    expect(response.status).toBe(410);
    expect(await response.json()).toEqual({
      error: "Rezerwacja nie istnieje (usunięta lub odrzucona).",
    });
  });

  it("przy błędzie Google zwraca 502", async () => {
    getEvent.mockRejectedValue(new Error("500"));
    expect((await act("studio", "approve")).status).toBe(502);
  });
});

describe("studio", () => {
  it("zatwierdza oczekującą rezerwację i wysyła klientowi potwierdzenie", async () => {
    const response = await act("studio", "approve");

    expect(response.status).toBe(200);
    expect((await response.json()).message).toMatch(/zatwierdzona/);
    expect(patchEvent).toHaveBeenCalledWith(
      "evt1",
      expect.objectContaining({
        status: "confirmed",
        summary: "Wynajem: Anna",
      }),
    );
    const [mail] = mails();
    expect(mail).toMatchObject({
      to: "anna@example.com",
      replyTo: "studio@example.com",
      subject: "LABB Studio: rezerwacja potwierdzona",
    });
    expect(mail.html).toContain("/rezerwacja/zarzadzaj?id=evt1&amp;r=klient");
  });

  it("nie zatwierdza drugi raz (409)", async () => {
    getEvent.mockResolvedValue(event("confirmed"));

    const response = await act("studio", "approve");

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Rezerwacja jest już zatwierdzona.",
    });
    expect(patchEvent).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("odrzuca oczekującą: usuwa wydarzenie, zwalnia termin, pisze do klienta", async () => {
    const response = await act("studio", "reject");

    expect(response.status).toBe(200);
    expect(deleteEvent).toHaveBeenCalledWith("evt1");
    expect(clearCache).toHaveBeenCalled();
    expect(mails()[0]).toMatchObject({
      to: "anna@example.com",
      subject: "LABB Studio: nie możemy przyjąć rezerwacji",
    });
  });

  it("nie odrzuca zatwierdzonej, do tego służy odwołanie (409)", async () => {
    getEvent.mockResolvedValue(event("confirmed"));

    expect((await act("studio", "reject")).status).toBe(409);
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  it("odwołuje zatwierdzoną: usuwa wydarzenie i pisze do klienta", async () => {
    getEvent.mockResolvedValue(event("confirmed"));

    const response = await act("studio", "cancel");

    expect(response.status).toBe(200);
    expect(deleteEvent).toHaveBeenCalledWith("evt1");
    expect(clearCache).toHaveBeenCalled();
    expect(mails()[0]).toMatchObject({
      to: "anna@example.com",
      subject: "LABB Studio: rezerwacja odwołana",
    });
  });

  it("oczekującej nie odwołuje, tylko odrzuca (409)", async () => {
    expect((await act("studio", "cancel")).status).toBe(409);
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  describe("zmiana terminu przez studio", () => {
    const NEXT = {
      start: warsawInstant("2027-01-15", 17 * 60 + 45),
      end: warsawInstant("2027-01-15", 19 * 60 + 45),
    };
    const move = () =>
      act("studio", "reschedule", {
        start: new Date(NEXT.start).toISOString(),
        end: new Date(NEXT.end).toISOString(),
      });

    it("zatwierdzona zostaje zatwierdzona, a klient dostaje mail", async () => {
      getEvent.mockResolvedValue(event("confirmed"));

      const response = await move();

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.message).toMatch(/Klient dostał wiadomość/);
      expect(body.manageUrl).toContain("r=studio");
      expect(patchEvent).toHaveBeenCalledWith(
        "evt1",
        expect.objectContaining({
          status: "confirmed",
          summary: "Wynajem: Anna",
          start: {
            dateTime: new Date(NEXT.start).toISOString(),
            timeZone: "Europe/Warsaw",
          },
        }),
      );
      expect(clearCache).toHaveBeenCalled();
      expect(mails()).toHaveLength(1);
      expect(mails()[0]).toMatchObject({
        to: "anna@example.com",
        subject: "LABB Studio: zmiana terminu rezerwacji",
      });
      expect(mails()[0].html).toContain("zmieniliśmy termin");
      expect(mails()[0].html).toContain("r=klient");
    });

    it("oczekująca zostaje oczekującą", async () => {
      await move();
      expect(patchEvent).toHaveBeenCalledWith(
        "evt1",
        expect.objectContaining({ status: "tentative" }),
      );
    });

    it("nie podlega limitowi 2 dni dla klienta", async () => {
      vi.setSystemTime(new Date("2027-01-14T09:00:00Z"));
      expect((await move()).status).toBe(200);
    });
  });
});

describe("klient", () => {
  it("nie może zatwierdzić ani odrzucić (403)", async () => {
    expect((await act("klient", "approve")).status).toBe(403);
    expect((await act("klient", "reject")).status).toBe(403);
    expect(patchEvent).not.toHaveBeenCalled();
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  it("odwołuje rezerwację do 2 dni przed: usuwa ją i pisze do obu stron", async () => {
    getEvent.mockResolvedValue(event("confirmed"));

    const response = await act("klient", "cancel");

    expect(response.status).toBe(200);
    expect(deleteEvent).toHaveBeenCalledWith("evt1");
    expect(clearCache).toHaveBeenCalled();
    const [studio, client] = mails();
    expect(studio).toMatchObject({
      to: "studio@example.com",
      replyTo: "anna@example.com",
    });
    expect(studio.subject).toMatch(/^Rezerwacja odwołana przez klienta/);
    expect(client).toMatchObject({
      to: "anna@example.com",
      subject: "LABB Studio: odwołanie rezerwacji",
    });
  });

  it("po terminie zmian nie odwołuje (403) i podaje telefon", async () => {
    vi.setSystemTime(new Date("2027-01-14T09:00:00Z"));

    const response = await act("klient", "cancel");

    expect(response.status).toBe(403);
    expect((await response.json()).error).toContain("+48 535 520 745");
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  describe("zmiana terminu", () => {
    const NEXT = {
      start: warsawInstant("2027-01-15", 17 * 60 + 45),
      end: warsawInstant("2027-01-15", 19 * 60 + 45),
    };
    const reschedule = (range = NEXT) =>
      act("klient", "reschedule", {
        start: new Date(range.start).toISOString(),
        end: new Date(range.end).toISOString(),
      });

    it("przenosi rezerwację (z pominięciem jej samej przy zajętości) i pisze do obu stron", async () => {
      // Własne wydarzenie nachodzi na nowy termin, ale go nie blokuje.
      listEvents.mockResolvedValue([{ id: "evt1", ...event() }]);

      const response = await reschedule();

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.message).toMatch(/czeka na potwierdzenie/);
      expect(body.manageUrl).toMatch(
        /^https:\/\/labbstudio\.pl\/rezerwacja\/zarzadzaj\?id=evt1&r=klient&/,
      );
      expect(patchEvent).toHaveBeenCalledWith(
        "evt1",
        expect.objectContaining({
          status: "tentative",
          start: {
            dateTime: new Date(NEXT.start).toISOString(),
            timeZone: "Europe/Warsaw",
          },
        }),
      );
      expect(clearCache).toHaveBeenCalled();
      const [studio, client] = mails();
      expect(studio.subject).toMatch(/^Zmiana terminu \(oczekuje\): Anna/);
      expect(studio.html).toContain("r=studio");
      expect(client.subject).toBe("LABB Studio: zmiana terminu rezerwacji");
    });

    it("nie przenosi na zajęty termin (409)", async () => {
      listEvents.mockResolvedValue([
        {
          id: "other",
          status: "confirmed",
          start: { dateTime: "2027-01-15T20:30:00+01:00" },
          end: { dateTime: "2027-01-15T21:30:00+01:00" },
        },
      ]);

      const response = await reschedule();

      expect(response.status).toBe(409);
      expect(patchEvent).not.toHaveBeenCalled();
    });

    it("nie przenosi na niepoprawny termin (400)", async () => {
      const response = await reschedule({
        start: warsawInstant("2027-01-15", 21 * 60),
        end: warsawInstant("2027-01-15", 23 * 60),
      });

      expect(response.status).toBe(400);
      expect(patchEvent).not.toHaveBeenCalled();
    });

    it("bez nowego terminu odpowiada 400", async () => {
      expect((await act("klient", "reschedule")).status).toBe(400);
    });

    it("po terminie zmian nie przenosi (403)", async () => {
      vi.setSystemTime(new Date("2027-01-14T09:00:00Z"));
      expect((await reschedule()).status).toBe(403);
      expect(patchEvent).not.toHaveBeenCalled();
    });
  });
});
