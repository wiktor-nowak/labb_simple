import { describe, expect, it } from "vitest";
import {
  canClientChange,
  clientDeadline,
  confirmChanges,
  readBooking,
  rescheduleChanges,
  type BookingRecord,
} from "./bookingEvent";
import type { FullEvent } from "./googleCalendar";
import { buildPendingEvent, type Rezerwacja } from "./rezerwacja";
import { warsawInstant } from "./warsawTime";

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
  dostarczamy: ["gafer", "scenografia"],
  wiadomosc: "Sesja",
  range: RANGE,
};

/** The pending event as Google gives it back. */
function pendingEvent(): FullEvent {
  return {
    id: "evt1",
    htmlLink: "https://cal/e/1",
    ...JSON.parse(JSON.stringify(buildPendingEvent(DATA))),
    start: { dateTime: "2027-01-15T16:45:00+01:00" },
    end: { dateTime: "2027-01-15T18:45:00+01:00" },
  };
}

const RECORD: BookingRecord = {
  id: "evt1",
  status: "pending",
  range: RANGE,
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: false,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer", "scenografia"],
  htmlLink: "https://cal/e/1",
};

describe("readBooking", () => {
  it("odczytuje rezerwację z wydarzenia utworzonego przez stronę", () => {
    expect(readBooking(pendingEvent())).toEqual(RECORD);
  });

  it("rozpoznaje rezerwację zatwierdzoną", () => {
    const event = pendingEvent();
    event.extendedProperties!.private!.labbStatus = "confirmed";
    expect(readBooking(event)?.status).toBe("confirmed");
  });

  it("radzi sobie ze starszym wydarzeniem bez telefonu i usług", () => {
    const event = pendingEvent();
    event.extendedProperties = {
      private: {
        labbBooking: "1",
        labbStatus: "pending",
        clientName: "Anna",
        clientEmail: "anna@example.com",
      },
    };
    expect(readBooking(event)).toEqual({
      ...RECORD,
      telefon: "",
      zgodaTelefon: false,
      potrzeba: "",
      dostarczamy: [],
    });
  });

  it("pomija wydarzenia, które nie są rezerwacją ze strony", () => {
    expect(
      readBooking({ ...pendingEvent(), extendedProperties: undefined }),
    ).toBeNull();
    expect(
      readBooking({ ...pendingEvent(), start: { date: "2027-01-15" } }),
    ).toBeNull();
  });
});

describe("confirmChanges", () => {
  const changes = confirmChanges(RECORD, pendingEvent());

  it("zatwierdza wydarzenie: status, tytuł, kolor i znacznik", () => {
    expect(changes.status).toBe("confirmed");
    expect(changes.summary).toBe("Wynajem: Anna");
    expect(changes.colorId).toBe("10");
    expect(changes.extendedProperties.private).toMatchObject({
      labbBooking: "1",
      labbStatus: "confirmed",
      clientEmail: "anna@example.com",
    });
  });

  it("dopisuje do opisu plan: przygotowanie, wynajem, sprzątanie", () => {
    expect(changes.description).toContain("zatwierdzona");
    expect(changes.description).not.toContain("oczekuje");
    expect(changes.description).toContain("Przygotowanie: 15:45–16:45");
    expect(changes.description).toContain("Wynajem: 16:45–18:45");
    expect(changes.description).toContain("Sprzątanie: 18:45–19:45");
    // Dane klienta z opisu zostają.
    expect(changes.description).toContain("E-mail: anna@example.com");
  });
});

describe("rescheduleChanges", () => {
  const next = {
    start: warsawInstant("2027-01-20", 9 * 60),
    end: warsawInstant("2027-01-20", 11 * 60),
  };
  const confirmed = {
    ...pendingEvent(),
    ...confirmChanges(RECORD, pendingEvent()),
  };
  const changes = rescheduleChanges(
    { ...RECORD, status: "confirmed" },
    confirmed,
    next,
  );

  it("przenosi wydarzenie na nowy termin w strefie Warszawy", () => {
    expect(changes.start).toEqual({
      dateTime: new Date(next.start).toISOString(),
      timeZone: "Europe/Warsaw",
    });
    expect(changes.end.dateTime).toBe(new Date(next.end).toISOString());
  });

  it("przywraca status oczekującej rezerwacji", () => {
    expect(changes.status).toBe("tentative");
    expect(changes.summary).toBe("[OCZEKUJE] Anna: Wynajem studia");
    expect(changes.colorId).toBe("5");
    expect(changes.extendedProperties.private.labbStatus).toBe("pending");
  });

  it("zmiana przez studio zachowuje zatwierdzenie i plan dla nowych godzin", () => {
    const kept = rescheduleChanges(
      { ...RECORD, status: "confirmed" },
      confirmed,
      next,
      { keepStatus: true },
    );
    expect(kept.status).toBe("confirmed");
    expect(kept.summary).toBe("Wynajem: Anna");
    expect(kept.colorId).toBe("10");
    expect(kept.extendedProperties.private.labbStatus).toBe("confirmed");
    expect(kept.description).toContain("Wynajem: 9:00–11:00");
    expect(kept.description).toContain("śr 20.01, 9:00–11:00 (2 h)");
    expect(kept.start.dateTime).toBe(new Date(next.start).toISOString());
  });

  it("w opisie podaje nowy termin, poprzedni termin i nie ma starego planu", () => {
    expect(changes.description).toContain("śr 20.01, 9:00–11:00 (2 h)");
    expect(changes.description).toContain(
      "zmiana terminu z pt 15.01, 16:45–18:45 (2 h)",
    );
    expect(changes.description).not.toContain("Przygotowanie:");
    expect(changes.description).toContain("E-mail: anna@example.com");
  });
});

describe("limit zmian dla klienta: do 2 dni przed dniem rezerwacji", () => {
  // Rezerwacja w piątek 15.01 → zmiany do środy 13.01 włącznie.
  it("ostatni dzień zmian to 2 dni przed dniem rezerwacji", () => {
    expect(clientDeadline(RANGE)).toBe("2027-01-13");
  });

  it.each([
    ["we wtorek", "2027-01-12T12:00:00Z", true],
    ["w środę o 23:59", "2027-01-13T22:59:00Z", true],
    ["w czwartek o północy", "2027-01-13T23:00:00Z", false],
    ["w dniu rezerwacji", "2027-01-15T08:00:00Z", false],
  ])("%s: %s", (_, now, allowed) => {
    expect(canClientChange(RANGE, Date.parse(now))).toBe(allowed);
  });

  it("liczy dni po polsku także przy zmianie czasu", () => {
    // Rezerwacja we wtorek 30.03.2027 (po zmianie czasu 28.03).
    const range = {
      start: warsawInstant("2027-03-30", 10 * 60),
      end: warsawInstant("2027-03-30", 12 * 60),
    };
    expect(clientDeadline(range)).toBe("2027-03-28");
    expect(canClientChange(range, Date.parse("2027-03-28T21:59:00Z"))).toBe(
      true,
    );
    expect(canClientChange(range, Date.parse("2027-03-28T22:00:00Z"))).toBe(
      false,
    );
  });
});
