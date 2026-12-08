import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listEvents } = vi.hoisted(() => ({ listEvents: vi.fn() }));

vi.mock("../../lib/googleCalendar", () => ({ listEvents }));

import { linkParams, type LinkRole } from "../../lib/bookingLink";
import { clearBusyTimeCache } from "../../lib/busyTime";
import { warsawInstant } from "../../lib/warsawTime";
import { GET } from "./route";

const NOW = "2027-01-13T09:00:00Z"; // środa 13.01

function get(query: string) {
  return GET(new Request(`http://localhost/api/dostepnosc?${query}`));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(NOW));
  clearBusyTimeCache();
  listEvents.mockReset().mockResolvedValue([
    {
      status: "confirmed",
      summary: "Sesja: Anna Kowalska",
      description: "tel. 600 000 000",
      id: "evt1",
      start: { dateTime: "2027-01-14T14:00:00+01:00" },
      end: { dateTime: "2027-01-14T17:00:00+01:00" },
    },
  ]);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
});

describe("GET /api/dostepnosc", () => {
  it("zwraca wyłącznie zajęte przedziały z buforem, bez szczegółów wydarzeń", async () => {
    const response = await get("od=2027-01-11&do=2027-01-17");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      busy: [
        {
          start: "2027-01-14T12:00:00.000Z",
          end: "2027-01-14T17:00:00.000Z",
        },
      ],
    });
  });

  it("pyta Google o cały zakres dni, poszerzony o bufor", async () => {
    await get("od=2027-01-11&do=2027-01-17");

    const hour = 60 * 60_000;
    expect(listEvents).toHaveBeenCalledWith(
      warsawInstant("2027-01-11", 0) - hour,
      warsawInstant("2027-01-18", 0) + hour,
    );
  });

  it("przez 60 s odpowiada z pamięci, potem pyta Google ponownie", async () => {
    await get("od=2027-01-11&do=2027-01-17");
    await get("od=2027-01-11&do=2027-01-17");
    expect(listEvents).toHaveBeenCalledTimes(1);

    vi.setSystemTime(new Date(Date.parse(NOW) + 61_000));
    await get("od=2027-01-11&do=2027-01-17");
    expect(listEvents).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["bez parametrów", ""],
    ["z błędnym formatem daty", "od=11.01.2027&do=2027-01-17"],
    ["z nieistniejącą datą", "od=2027-02-30&do=2027-03-01"],
    ["z odwróconym zakresem", "od=2027-01-17&do=2027-01-11"],
    ["z zakresem dłuższym niż 6 tygodni", "od=2027-01-11&do=2027-02-22"],
    ["z zakresem sprzed bieżącego tygodnia", "od=2027-01-04&do=2027-01-10"],
    ["z zakresem za horyzontem", "od=2027-04-19&do=2027-04-25"],
  ])("odrzuca zapytanie %s (400) i nie pyta Google", async (_, query) => {
    const response = await get(query);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Niepoprawny zakres dat.",
    });
    expect(listEvents).not.toHaveBeenCalled();
  });

  it("przyjmuje tydzień, w którym wypada ostatni dzień horyzontu", async () => {
    // horyzont: 13.04.2027 (wtorek) → tydzień 12–18.04
    const response = await get("od=2027-04-12&do=2027-04-18");
    expect(response.status).toBe(200);
  });

  it("przy błędzie Google zwraca 502 z ogólnym komunikatem", async () => {
    listEvents.mockRejectedValue(new Error("403 forbidden: calendar abc@..."));

    const response = await get("od=2027-01-11&do=2027-01-17");

    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      error: "Nie udało się pobrać dostępności.",
    });
    expect(console.error).toHaveBeenCalled();
  });

  describe("przy zmianie terminu (link klienta)", () => {
    const SECRET = "s".repeat(32);
    const link = (role: LinkRole) =>
      linkParams(
        { id: "evt1", role, exp: Date.parse("2027-01-14T16:00:00Z") },
        SECRET,
      );

    beforeEach(() => vi.stubEnv("BOOKING_SECRET", SECRET));

    it.each(["klient", "studio"] as const)(
      "pomija rezerwację przenoszoną z linku (%s) i nie korzysta z pamięci",
      async (role) => {
        await get("od=2027-01-11&do=2027-01-17"); // trafia do pamięci

        const response = await get(`od=2027-01-11&do=2027-01-17&${link(role)}`);

        expect(await response.json()).toEqual({ busy: [] });
        expect(listEvents).toHaveBeenCalledTimes(2);
      },
    );

    it.each([
      [
        "zmienionym podpisem",
        () => link("klient").replace(/sig=\w+/, `sig=${"0".repeat(64)}`),
      ],
    ])("z %s pokazuje zwykłą zajętość", async (_, query) => {
      const response = await get(`od=2027-01-11&do=2027-01-17&${query()}`);
      expect((await response.json()).busy).toHaveLength(1);
    });
  });
});
