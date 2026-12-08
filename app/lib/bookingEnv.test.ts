import { describe, expect, it } from "vitest";
import {
  getBookingSecret,
  getGoogleCalendarEnv,
  getSiteUrl,
} from "./bookingEnv";

const PEM =
  "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg\n-----END PRIVATE KEY-----\n";

const GOOGLE_ENV = {
  GOOGLE_SERVICE_ACCOUNT_EMAIL: "labb@labb-studio.iam.gserviceaccount.com",
  GOOGLE_PRIVATE_KEY: PEM,
  GOOGLE_CALENDAR_ID: "abc123@group.calendar.google.com",
};

describe("getGoogleCalendarEnv", () => {
  it("zwraca konfigurację, gdy wszystkie zmienne są ustawione", () => {
    expect(getGoogleCalendarEnv(GOOGLE_ENV)).toEqual({
      serviceAccountEmail: "labb@labb-studio.iam.gserviceaccount.com",
      privateKey: PEM,
      calendarId: "abc123@group.calendar.google.com",
    });
  });

  it("zamienia zapisane w jednej linii \\n na prawdziwe nowe linie w kluczu", () => {
    const oneLine = PEM.replace(/\n/g, "\\n");

    const { privateKey } = getGoogleCalendarEnv({
      ...GOOGLE_ENV,
      GOOGLE_PRIVATE_KEY: oneLine,
    });

    expect(privateKey).toBe(PEM);
  });

  it("przycina białe znaki wokół e-maila i ID kalendarza", () => {
    const config = getGoogleCalendarEnv({
      ...GOOGLE_ENV,
      GOOGLE_SERVICE_ACCOUNT_EMAIL: "  labb@x.iam.gserviceaccount.com ",
      GOOGLE_CALENDAR_ID: " abc@group.calendar.google.com\n",
    });

    expect(config.serviceAccountEmail).toBe("labb@x.iam.gserviceaccount.com");
    expect(config.calendarId).toBe("abc@group.calendar.google.com");
  });

  it("wymienia w błędzie wszystkie brakujące zmienne naraz i wskazuje instrukcję", () => {
    expect(() =>
      getGoogleCalendarEnv({
        GOOGLE_PRIVATE_KEY: PEM,
        GOOGLE_CALENDAR_ID: "   ",
      }),
    ).toThrow(
      "Brak konfiguracji Google Calendar: GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_CALENDAR_ID (zob. docs/google-calendar-setup.md)",
    );
  });

  it("odrzuca klucz, który nie jest kluczem prywatnym PEM", () => {
    expect(() =>
      getGoogleCalendarEnv({ ...GOOGLE_ENV, GOOGLE_PRIVATE_KEY: "abc" }),
    ).toThrow("GOOGLE_PRIVATE_KEY nie wygląda na klucz prywatny");
  });

  it("odrzuca obcięty klucz (bez końcowego znacznika)", () => {
    const truncated = PEM.slice(0, PEM.indexOf("-----END"));
    expect(() =>
      getGoogleCalendarEnv({ ...GOOGLE_ENV, GOOGLE_PRIVATE_KEY: truncated }),
    ).toThrow("GOOGLE_PRIVATE_KEY nie wygląda na klucz prywatny");
  });

  it("usuwa znaki CR z klucza zapisanego z windowsowymi końcami linii", () => {
    const { privateKey } = getGoogleCalendarEnv({
      ...GOOGLE_ENV,
      GOOGLE_PRIVATE_KEY: PEM.replace(/\n/g, "\r\n"),
    });

    expect(privateKey).toBe(PEM);
  });

  it("nie ujawnia wartości klucza w komunikacie błędu", () => {
    const secret = "super-secret-value";

    let message = "";
    try {
      getGoogleCalendarEnv({ ...GOOGLE_ENV, GOOGLE_PRIVATE_KEY: secret });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).not.toBe("");
    expect(message).not.toContain(secret);
  });
});

describe("getBookingSecret", () => {
  it("zwraca sekret o długości co najmniej 32 znaków", () => {
    const secret = "a".repeat(32);
    expect(getBookingSecret({ BOOKING_SECRET: secret })).toBe(secret);
  });

  it("odrzuca brakujący sekret", () => {
    expect(() => getBookingSecret({})).toThrow(
      "Brak konfiguracji rezerwacji: BOOKING_SECRET",
    );
  });

  it("odrzuca zbyt krótki sekret", () => {
    expect(() => getBookingSecret({ BOOKING_SECRET: "a".repeat(31) })).toThrow(
      "BOOKING_SECRET musi mieć co najmniej 32 znaki",
    );
  });
});

describe("getSiteUrl", () => {
  it("zwraca sam origin bez końcowego ukośnika", () => {
    expect(getSiteUrl({ SITE_URL: "https://labbstudio.pl/" })).toBe(
      "https://labbstudio.pl",
    );
  });

  it("dopuszcza http (np. lokalnie) z portem", () => {
    expect(getSiteUrl({ SITE_URL: "http://localhost:3000" })).toBe(
      "http://localhost:3000",
    );
  });

  it("odrzuca brakujący adres", () => {
    expect(() => getSiteUrl({})).toThrow(
      "Brak konfiguracji rezerwacji: SITE_URL",
    );
  });

  it.each([
    "labbstudio.pl",
    "ftp://labbstudio.pl",
    "https://user:pass@labbstudio.pl",
    "https://labbstudio.pl/rezerwacja",
  ])("odrzuca adres, który nie jest samym originem http(s): %s", (value) => {
    expect(() => getSiteUrl({ SITE_URL: value })).toThrow(
      "SITE_URL musi być adresem strony, np. https://labbstudio.pl",
    );
  });
});
