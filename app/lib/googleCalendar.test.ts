import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAccessToken } = vi.hoisted(() => ({ getAccessToken: vi.fn() }));

vi.mock("./googleAuth", () => ({
  getCalendarAuth: () => ({ getAccessToken }),
}));

import {
  GoogleCalendarError,
  createEvent,
  deleteEvent,
  getEvent,
  listEvents,
  patchEvent,
} from "./googleCalendar";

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
    expect(fields).toBe(
      "items(id,status,transparency,start,end),nextPageToken",
    );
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

const EVENT_URL =
  "https://www.googleapis.com/calendar/v3/calendars/abc%40group.calendar.google.com/events/evt%2F1";

describe("getEvent", () => {
  it("pobiera jedno wydarzenie po id", async () => {
    fetchMock.mockResolvedValue(respond({ id: "evt/1", ...EVENT }));

    expect(await getEvent("evt/1")).toEqual({ id: "evt/1", ...EVENT });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(EVENT_URL);
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer tok");
  });

  it.each([404, 410])(
    "zwraca null, gdy wydarzenia nie ma (%i)",
    async (status) => {
      fetchMock.mockResolvedValue(respond({}, status));
      expect(await getEvent("evt/1")).toBeNull();
    },
  );

  it("zwraca null dla wydarzenia anulowanego", async () => {
    fetchMock.mockResolvedValue(respond({ ...EVENT, status: "cancelled" }));
    expect(await getEvent("evt/1")).toBeNull();
  });

  it("rzuca GoogleCalendarError przy innym błędzie", async () => {
    fetchMock.mockResolvedValue(respond({}, 500));
    await expect(getEvent("evt/1")).rejects.toMatchObject({ status: 500 });
  });
});

describe("patchEvent", () => {
  it("wysyła zmiany PATCH-em jako JSON i zwraca link", async () => {
    fetchMock.mockResolvedValue(
      respond({ id: "evt/1", htmlLink: "https://cal/e/1" }),
    );

    const result = await patchEvent("evt/1", { status: "confirmed" });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(EVENT_URL);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ status: "confirmed" });
    expect(result).toEqual({ id: "evt/1", htmlLink: "https://cal/e/1" });
  });

  it("rzuca GoogleCalendarError ze statusem przy błędzie", async () => {
    fetchMock.mockResolvedValue(respond({}, 404));
    await expect(patchEvent("evt/1", {})).rejects.toMatchObject({
      status: 404,
    });
  });
});

describe("deleteEvent", () => {
  it("usuwa wydarzenie DELETE-em", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await deleteEvent("evt/1");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(EVENT_URL);
    expect(init.method).toBe("DELETE");
  });

  it.each([404, 410])(
    "nie rzuca, gdy wydarzenia już nie ma (%i)",
    async (status) => {
      fetchMock.mockResolvedValue(respond({}, status));
      await expect(deleteEvent("evt/1")).resolves.toBeUndefined();
    },
  );

  it("rzuca GoogleCalendarError przy innym błędzie", async () => {
    fetchMock.mockResolvedValue(respond({}, 500));
    await expect(deleteEvent("evt/1")).rejects.toBeInstanceOf(
      GoogleCalendarError,
    );
  });
});
