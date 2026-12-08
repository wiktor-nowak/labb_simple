import { beforeEach, describe, expect, it, vi } from "vitest";

const { getEvent, patchEvent, deleteEvent } = vi.hoisted(() => ({
  getEvent: vi.fn(),
  patchEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));

vi.mock("./googleCalendar", () => ({ getEvent, patchEvent, deleteEvent }));

import { linkParams, type LinkRole } from "./bookingLink";
import { loadManageView, loadReschedule } from "./manageView";
import { buildPendingEvent, type Rezerwacja } from "./rezerwacja";
import { warsawInstant } from "./warsawTime";

const SECRET = "s".repeat(32);
const NOW = Date.parse("2027-01-13T09:00:00Z");
const RANGE = {
  start: warsawInstant("2027-01-15", 16 * 60 + 45),
  end: warsawInstant("2027-01-15", 18 * 60 + 45),
};
const DATA: Rezerwacja = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: false,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer"],
  wiadomosc: "",
  range: RANGE,
};

function event(status = "pending") {
  const e = JSON.parse(JSON.stringify(buildPendingEvent(DATA)));
  e.id = "evt1";
  e.extendedProperties.private.labbStatus = status;
  return e;
}

const query = (role: LinkRole) =>
  Object.fromEntries(
    new URLSearchParams(
      linkParams({ id: "evt1", role, exp: RANGE.end }, SECRET),
    ),
  );

beforeEach(() => {
  vi.stubEnv("BOOKING_SECRET", SECRET);
  getEvent.mockReset().mockResolvedValue(event());
  patchEvent.mockReset();
  deleteEvent.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("loadManageView", () => {
  it("dla linku studia pokazuje dane klienta i akcje dla oczekującej", async () => {
    const view = await loadManageView(query("studio"), NOW);

    expect(view).toMatchObject({
      kind: "ok",
      role: "studio",
      status: "pending",
      name: "Anna",
      term: "pt 15.01, 16:45–18:45 (2 h)",
      actions: ["approve", "reject", "reschedule"],
    });
    if (view.kind !== "ok") throw new Error();
    expect(view.details).toEqual([
      {
        label: "E-mail",
        value: "anna@example.com",
        href: "mailto:anna@example.com",
      },
      { label: "Telefon", value: "535 520 745", href: "tel:+48535520745" },
      { label: "Kontakt telefoniczny", value: "Nie, przez WhatsApp" },
      { label: "Czego potrzebuje", value: "Wynajem studia" },
      { label: "Co dostarczamy", value: "Przeszkolony oświetleniowiec" },
    ]);
    expect(new URLSearchParams(view.query).get("r")).toBe("studio");
  });

  it("dla zatwierdzonej studio może odwołać albo zmienić termin", async () => {
    getEvent.mockResolvedValue(event("confirmed"));
    const view = await loadManageView(query("studio"), NOW);
    expect(view).toMatchObject({
      status: "confirmed",
      actions: ["cancel", "reschedule"],
    });
  });

  it("dla linku klienta pokazuje usługi i limit zmian, bez danych kontaktowych", async () => {
    const view = await loadManageView(query("klient"), NOW);

    expect(view).toMatchObject({
      kind: "ok",
      role: "klient",
      actions: ["cancel", "reschedule"],
      deadline: "śr 13.01",
    });
    if (view.kind !== "ok") throw new Error();
    expect(view.details).toEqual([
      {
        label: "Co dostarczamy",
        value: "Wynajem studia, Przeszkolony oświetleniowiec",
      },
    ]);
  });

  it("po terminie zmian klient nie ma akcji", async () => {
    const view = await loadManageView(
      query("klient"),
      Date.parse("2027-01-14T09:00:00Z"),
    );
    expect(view).toMatchObject({ kind: "ok", actions: [] });
  });

  it("tylko czyta kalendarz: niczego nie zmienia", async () => {
    await loadManageView(query("studio"), NOW);
    expect(getEvent).toHaveBeenCalledWith("evt1");
    expect(patchEvent).not.toHaveBeenCalled();
    expect(deleteEvent).not.toHaveBeenCalled();
  });

  it("zły link: invalid, bez czytania kalendarza", async () => {
    const view = await loadManageView({ ...query("studio"), id: "x" }, NOW);
    expect(view).toEqual({ kind: "invalid" });
    expect(getEvent).not.toHaveBeenCalled();
  });

  it("bez BOOKING_SECRET: invalid", async () => {
    vi.stubEnv("BOOKING_SECRET", "");
    expect(await loadManageView(query("studio"), NOW)).toEqual({
      kind: "invalid",
    });
  });

  it("usunięte wydarzenie: gone", async () => {
    getEvent.mockResolvedValue(null);
    expect(await loadManageView(query("studio"), NOW)).toEqual({
      kind: "gone",
    });
  });

  it("błąd Google: error", async () => {
    getEvent.mockRejectedValue(new Error("500"));
    expect(await loadManageView(query("studio"), NOW)).toEqual({
      kind: "error",
    });
  });
});

describe("loadReschedule (kalendarz otwarty z linku klienta)", () => {
  it("bez linku: zwykły kalendarz, bez czytania rezerwacji", async () => {
    expect(await loadReschedule({}, NOW)).toEqual({ kind: "none" });
    expect(getEvent).not.toHaveBeenCalled();
  });

  it("z ważnym linkiem klienta: tryb zmiany terminu", async () => {
    expect(await loadReschedule(query("klient"), NOW)).toEqual({
      kind: "ok",
      reschedule: {
        query: new URLSearchParams(query("klient")).toString(),
        term: "pt 15.01, 16:45–18:45 (2 h)",
        date: "2027-01-15",
        role: "klient",
      },
    });
  });

  it("z linkiem studia: tryb zmiany terminu, także po terminie zmian klienta", async () => {
    const result = await loadReschedule(
      query("studio"),
      Date.parse("2027-01-14T09:00:00Z"),
    );
    expect(result).toMatchObject({
      kind: "ok",
      reschedule: { role: "studio", date: "2027-01-15" },
    });
  });

  it.each([
    [
      "zmienionym linkiem",
      () => ({ ...query("klient"), id: "x" }),
      /nieprawidłowy albo wygasł/,
    ],
  ])("z %s: komunikat zamiast zmiany", async (_, q, message) => {
    const result = await loadReschedule(q(), NOW);
    expect(result.kind).toBe("refused");
    if (result.kind === "refused") expect(result.message).toMatch(message);
  });

  it("po terminie zmian: komunikat z telefonem", async () => {
    const result = await loadReschedule(
      query("klient"),
      Date.parse("2027-01-14T09:00:00Z"),
    );
    expect(result).toMatchObject({ kind: "refused" });
    if (result.kind === "refused") {
      expect(result.message).toContain("+48 535 520 745");
    }
  });

  it("usunięta rezerwacja: komunikat", async () => {
    getEvent.mockResolvedValue(null);
    expect(await loadReschedule(query("klient"), NOW)).toEqual({
      kind: "refused",
      message: "Rezerwacja nie istnieje (usunięta lub odrzucona).",
    });
  });
});
