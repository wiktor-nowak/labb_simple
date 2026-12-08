import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAccessToken } = vi.hoisted(() => ({ getAccessToken: vi.fn() }));

vi.mock("./googleAuth", () => ({
  getCalendarAuth: () => ({ getAccessToken }),
}));

import { GoogleCalendarError, createEvent, listEvents } from "./googleCalendar";

const FROM = Date.parse("2027-01-11T00:00:00Z");
const TO = Date.parse("2027-01-18T00:00:00Z");

const EVENT = {
  status: "confirmed",
  start: { dateTime: "2027-01-12T14:00:00+01:00" },
  end: { dateTime: "2027-01-12T17:00:00+01:00" },
};

let fetchMock: ReturnType<typeof vi.fn>;

function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubEnv("GOOGLE_CALENDAR_ID", "abc@group.calendar.google.com");
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_EMAIL", "labb@x.iam.gserviceaccount.com");
  vi.stubEnv(
    "GOOGLE_PRIVATE_KEY",
    "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----",
  );
  getAccessToken.mockReset().mockResolvedValue({ token: "tok" });
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

describe("listEvents", () => {
  it("pyta o rozwinięte wydarzenia z zakresu, z tokenem konta serwisowego", async () => {
    fetchMock.mockResolvedValue(respond({ items: [EVENT] }));

    await listEvents(FROM, TO);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(
      "https://www.googleapis.com/calendar/v3/calendars/abc%40group.calendar.google.com/events",
    );
    expect(parsed.searchParams.get("singleEvents")).toBe("true");
    expect(parsed.searchParams.get("timeMin")).toBe("2027-01-11T00:00:00.000Z");
    expect(parsed.searchParams.get("timeMax")).toBe("2027-01-18T00:00:00.000Z");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok");
  });

  it("pobiera tylko pola potrzebne do zajętości, bez tytułów i opisów", async () => {
    fetchMock.mockResolvedValue(respond({ items: [] }));

    await listEvents(FROM, TO);

    const fields = new URL(
      fetchMock.mock.calls[0][0] as string,
    ).searchParams.get("fields");
    expect(fields).toBe("items(status,transparency,start,end),nextPageToken");
  });

  it("zwraca wydarzenia ze wszystkich stron wyników", async () => {
    const second = { ...EVENT, status: "tentative" };
    fetchMock
      .mockResolvedValueOnce(respond({ items: [EVENT], nextPageToken: "p2" }))
      .mockResolvedValueOnce(respond({ items: [second] }));

    const events = await listEvents(FROM, TO);

    expect(events).toEqual([EVENT, second]);
    expect(
      new URL(fetchMock.mock.calls[1][0] as string).searchParams.get(
        "pageToken",
      ),
    ).toBe("p2");
  });

  it("zwraca pustą listę, gdy Google nie odeśle items", async () => {
    fetchMock.mockResolvedValue(respond({}));
    expect(await listEvents(FROM, TO)).toEqual([]);
  });

  it("rzuca GoogleCalendarError ze statusem, gdy Google odpowie błędem", async () => {
    fetchMock.mockResolvedValue(respond({ error: { message: "x" } }, 403));

    const error = await listEvents(FROM, TO).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GoogleCalendarError);
    expect((error as GoogleCalendarError).status).toBe(403);
  });

  it("rzuca błąd, gdy nie udało się zdobyć tokenu", async () => {
    getAccessToken.mockResolvedValue({ token: null });

    await expect(listEvents(FROM, TO)).rejects.toThrow(GoogleCalendarError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("createEvent", () => {
  const NEW_EVENT = {
    summary: "[OCZEKUJE] Anna: Wynajem studia",
    start: { dateTime: "2027-01-15T15:45:00.000Z", timeZone: "Europe/Warsaw" },
    end: { dateTime: "2027-01-15T17:45:00.000Z", timeZone: "Europe/Warsaw" },
    status: "tentative",
  };

  it("wysyła wydarzenie POST-em jako JSON i zwraca jego id i link", async () => {
    fetchMock.mockResolvedValue(
      respond({ id: "evt1", htmlLink: "https://calendar.google.com/e/1" }),
    );

    const created = await createEvent(NEW_EVENT);

    expect(created).toEqual({
      id: "evt1",
      htmlLink: "https://calendar.google.com/e/1",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "https://www.googleapis.com/calendar/v3/calendars/abc%40group.calendar.google.com/events",
    );
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("Authorization")).toBe("Bearer tok");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(String(init.body))).toEqual(NEW_EVENT);
  });

  it("rzuca GoogleCalendarError ze statusem przy błędzie", async () => {
    fetchMock.mockResolvedValue(respond({ error: {} }, 403));

    const error = await createEvent(NEW_EVENT).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(GoogleCalendarError);
    expect((error as GoogleCalendarError).status).toBe(403);
  });
});
