import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listEvents, createEvent, sendMail, createTransport, clearCache } =
  vi.hoisted(() => {
    const sendMail = vi.fn();
    return {
      listEvents: vi.fn(),
      createEvent: vi.fn(),
      sendMail,
      createTransport: vi.fn(() => ({ sendMail })),
      clearCache: vi.fn(),
    };
  });

vi.mock("../../lib/googleCalendar", () => ({ listEvents, createEvent }));
vi.mock("nodemailer", () => ({ default: { createTransport } }));
vi.mock("../../lib/busyTime", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../lib/busyTime")>()),
  clearBusyTimeCache: clearCache,
}));

import { warsawInstant } from "../../lib/warsawTime";
import { POST } from "./route";

const NOW = "2027-01-13T09:00:00Z"; // środa; rezerwacje od czwartku
const START = warsawInstant("2027-01-15", 16 * 60 + 45);
const END = warsawInstant("2027-01-15", 18 * 60 + 45);

const BODY = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: [],
  wiadomosc: "Sesja",
  zgodaRegulamin: true,
  website: "",
  start: new Date(START).toISOString(),
  end: new Date(END).toISOString(),
};

let ip = 0;
function post(body: unknown, address = `10.0.0.${++ip}`) {
  return POST(
    new Request("http://localhost/api/rezerwacja", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": `${address}, 172.16.0.1`,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  vi.stubEnv("GMAIL_USER", "studio@example.com");
  vi.stubEnv("GMAIL_APP_PASSWORD", "app-pass");
  listEvents.mockReset().mockResolvedValue([]);
  createEvent
    .mockReset()
    .mockResolvedValue({ id: "evt1", htmlLink: "https://cal/e/1" });
  sendMail.mockReset().mockResolvedValue({});
  createTransport.mockClear();
  clearCache.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/rezerwacja", () => {
  it("tworzy oczekujące wydarzenie i wysyła maile do studia i klienta", async () => {
    const response = await post(BODY);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, emailSent: true });

    expect(createEvent).toHaveBeenCalledTimes(1);
    const event = createEvent.mock.calls[0][0];
    expect(event.summary).toBe("[OCZEKUJE] Anna: Wynajem studia");
    expect(event.status).toBe("tentative");
    expect(event.start.dateTime).toBe(new Date(START).toISOString());

    expect(sendMail).toHaveBeenCalledTimes(2);
    const [studio, client] = sendMail.mock.calls.map((c) => c[0]);
    expect(studio).toMatchObject({
      to: "studio@example.com",
      replyTo: "anna@example.com",
    });
    expect(studio.text).toContain("https://cal/e/1");
    expect(studio.html).toContain("https://cal/e/1");
    expect(client.html).toContain("czeka na potwierdzenie");
    expect(client).toMatchObject({
      to: "anna@example.com",
      replyTo: "studio@example.com",
      subject: "LABB Studio: otrzymaliśmy zgłoszenie rezerwacji",
    });
  });

  it("w mailach daje podpisane linki do zarządzania: studia i klienta", async () => {
    vi.stubEnv("BOOKING_SECRET", "s".repeat(32));
    vi.stubEnv("SITE_URL", "https://labbstudio.pl");

    await post(BODY);

    const [studio, client] = sendMail.mock.calls.map((c) => c[0]);
    expect(studio.html).toMatch(
      /href="https:\/\/labbstudio\.pl\/rezerwacja\/zarzadzaj\?id=evt1&amp;r=studio&amp;/,
    );
    expect(client.html).toMatch(
      /href="https:\/\/labbstudio\.pl\/rezerwacja\/zarzadzaj\?id=evt1&amp;r=klient&amp;/,
    );
    expect(client.text).toContain("/rezerwacja/zarzadzaj?id=evt1&r=klient&");
  });

  it("sprawdza termin na świeżych danych z Google i czyści cache dostępności", async () => {
    await post(BODY);

    expect(listEvents).toHaveBeenCalledTimes(1);
    expect(clearCache).toHaveBeenCalledTimes(1);
  });

  it("odrzuca niepełne dane (400) bez wydarzenia i maili", async () => {
    const response = await post({ ...BODY, zgodaRegulamin: false });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Brak wymaganych danych." });
    expect(createEvent).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("odrzuca zbyt duże zgłoszenie (413) bez czytania go dalej", async () => {
    const response = await post({ ...BODY, wiadomosc: "a".repeat(25_000) });

    expect(response.status).toBe(413);
    expect(listEvents).not.toHaveBeenCalled();
  });

  it("odrzuca niepoprawny JSON (400)", async () => {
    const response = await post("{nie json");
    expect(response.status).toBe(400);
  });

  it("odrzuca termin, którego nie da się zarezerwować (400)", async () => {
    const today = warsawInstant("2027-01-13", 18 * 60);
    const response = await post({
      ...BODY,
      start: new Date(today).toISOString(),
      end: new Date(today + 60 * 60_000).toISOString(),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Niepoprawny termin." });
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("zwraca 409, gdy ktoś zajął termin w międzyczasie", async () => {
    listEvents.mockResolvedValue([
      {
        status: "tentative",
        start: { dateTime: "2027-01-15T19:00:00+01:00" },
        end: { dateTime: "2027-01-15T20:00:00+01:00" },
      },
    ]);

    const response = await post(BODY);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: "Ten termin właśnie został zajęty. Wybierz inny.",
    });
    expect(createEvent).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("przy błędzie odczytu z Google zwraca 502 bez wydarzenia", async () => {
    listEvents.mockRejectedValue(new Error("403"));

    const response = await post(BODY);

    expect(response.status).toBe(502);
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("gdy wydarzenie nie powstanie, zwraca 500 i nie wysyła maili", async () => {
    createEvent.mockRejectedValue(new Error("500"));

    const response = await post(BODY);

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Nie udało się zapisać rezerwacji.",
    });
    expect(sendMail).not.toHaveBeenCalled();
    expect(clearCache).not.toHaveBeenCalled();
  });

  it("gdy mail nie wyjdzie, rezerwacja zostaje, a klient dostaje sukces z informacją", async () => {
    sendMail.mockRejectedValue(new Error("SMTP"));

    const response = await post(BODY);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, emailSent: false });
    expect(createEvent).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalled();
  });

  it("bez konfiguracji poczty rezerwacja też zostaje", async () => {
    vi.stubEnv("GMAIL_APP_PASSWORD", "");

    const response = await post(BODY);

    expect(await response.json()).toEqual({ success: true, emailSent: false });
    expect(createEvent).toHaveBeenCalledTimes(1);
  });

  it("wypełnione pole-pułapka daje udawany sukces bez wydarzenia i maili", async () => {
    const response = await post({ ...BODY, website: "https://spam.example" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, emailSent: true });
    expect(listEvents).not.toHaveBeenCalled();
    expect(createEvent).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("przepuszcza 5 zgłoszeń z jednego IP na godzinę, szóste odrzuca (429)", async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await post(BODY, "192.168.1.1")).status);
    }

    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(await (await post(BODY, "192.168.1.1")).json()).toEqual({
      error: "Zbyt wiele zgłoszeń. Spróbuj ponownie za jakiś czas.",
    });
    expect((await post(BODY, "192.168.1.2")).status).toBe(200);
  });
});
