import { beforeEach, describe, expect, it, vi } from "vitest";
import type { WynajemPayload } from "../../lib/wynajem";

const { sendMail, createTransport } = vi.hoisted(() => {
  const sendMail = vi.fn();
  return { sendMail, createTransport: vi.fn(() => ({ sendMail })) };
});

vi.mock("nodemailer", () => ({ default: { createTransport } }));

import { POST } from "./route";

const VALID: WynajemPayload = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: " 535 520 745 ",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer"],
  termin: "2027-01-15",
  wiadomosc: "Sesja produktowa",
};

function request(body: unknown) {
  return new Request("http://localhost/api/wynajem", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.stubEnv("GMAIL_USER", "studio@example.com");
  vi.stubEnv("GMAIL_APP_PASSWORD", "app-pass");
  sendMail.mockReset().mockResolvedValue({});
  createTransport.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/wynajem", () => {
  it.each([
    ["bez imienia", { ...VALID, imie: "" }],
    ["bez e-maila", { ...VALID, email: "" }],
    ["bez telefonu", { ...VALID, telefon: "" }],
    ["z błędnym telefonem", { ...VALID, telefon: "123" }],
  ])("odrzuca zgłoszenie %s (400) i nie wysyła maila", async (_, body) => {
    const response = await POST(request(body));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Brak wymaganych danych." });
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("zwraca 500, gdy wysyłka nie jest skonfigurowana", async () => {
    vi.stubEnv("GMAIL_APP_PASSWORD", "");

    const response = await POST(request(VALID));

    expect(response.status).toBe(500);
    expect(sendMail).not.toHaveBeenCalled();
  });

  it("wysyła zapytanie na skrzynkę studia, z odpowiedzią do klienta", async () => {
    const response = await POST(request(VALID));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(createTransport).toHaveBeenCalledWith({
      service: "gmail",
      auth: { user: "studio@example.com", pass: "app-pass" },
    });
    expect(sendMail).toHaveBeenCalledTimes(1);
    const mail = sendMail.mock.calls[0][0];
    expect(mail.to).toBe("studio@example.com");
    expect(mail.replyTo).toBe("anna@example.com");
    expect(mail.subject).toBe("Nowe zapytanie wynajmu — Anna");
  });

  it("w treści maila są dane klienta i wszystkie opcje z zaznaczonymi wybranymi", async () => {
    await POST(request(VALID));

    const text: string = sendMail.mock.calls[0][0].text;
    expect(text).toContain("Telefon: 535 520 745");
    expect(text).toContain("TAK — klient zgadza się na telefon");
    expect(text).toContain("Preferowany termin: 2027-01-15");
    expect(text).toContain("[x] Przeszkolony oświetleniowiec");
    expect(text).toContain("[ ] Scenografia pod zamówienie");
    expect(text).toContain("Sesja produktowa");
  });

  it("bez zgody na telefon kieruje kontakt na WhatsApp, a puste pola oznacza myślnikiem", async () => {
    await POST(
      request({ ...VALID, zgodaTelefon: false, termin: "", wiadomosc: "" }),
    );

    const text: string = sendMail.mock.calls[0][0].text;
    expect(text).toContain("NIE — kontaktuj się przez WhatsApp");
    expect(text).toContain("Preferowany termin: —");
    expect(text.trimEnd().endsWith("WIADOMOŚĆ\n—")).toBe(true);
  });

  it("zwraca 500, gdy wysyłka maila się nie powiedzie", async () => {
    sendMail.mockRejectedValue(new Error("SMTP down"));

    const response = await POST(request(VALID));

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "Nie udało się wysłać zapytania.",
    });
  });
});
