import { beforeEach, describe, expect, it, vi } from "vitest";

const { JWT } = vi.hoisted(() => ({
  JWT: vi.fn(function (this: { options: unknown }, options: unknown) {
    this.options = options;
  }),
}));

vi.mock("google-auth-library", () => ({ JWT }));

const PEM =
  "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBg\n-----END PRIVATE KEY-----\n";

beforeEach(() => {
  vi.resetModules();
  JWT.mockClear();
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "labb@x.iam.gserviceaccount.com");
  vi.stubEnv("GOOGLE_PRIVATE_KEY", PEM.replace(/\n/g, "\\n"));
  vi.stubEnv("GOOGLE_CALENDAR_ID", "abc@group.calendar.google.com");
});

describe("getCalendarAuth", () => {
  it("tworzy klienta konta serwisowego z uprawnieniem tylko do wydarzeń", async () => {
    const { getCalendarAuth, CALENDAR_SCOPE } = await import("./googleAuth");

    getCalendarAuth();

    expect(CALENDAR_SCOPE).toBe(
      "https://www.googleapis.com/auth/calendar.events",
    );
    expect(JWT).toHaveBeenCalledWith({
      email: "labb@x.iam.gserviceaccount.com",
      key: PEM,
      scopes: [CALENDAR_SCOPE],
    });
  });

  it("używa jednego klienta w całym procesie (klient sam odświeża token)", async () => {
    const { getCalendarAuth } = await import("./googleAuth");

    const first = getCalendarAuth();
    const second = getCalendarAuth();

    expect(second).toBe(first);
    expect(JWT).toHaveBeenCalledTimes(1);
  });

  it("przy braku konfiguracji rzuca czytelny błąd i nie tworzy klienta", async () => {
    vi.stubEnv("GOOGLE_PRIVATE_KEY", "");
    const { getCalendarAuth } = await import("./googleAuth");

    expect(() => getCalendarAuth()).toThrow(
      "Brak konfiguracji Google Calendar: GOOGLE_PRIVATE_KEY",
    );
    expect(JWT).not.toHaveBeenCalled();
  });
});
