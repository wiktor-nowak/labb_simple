import { describe, expect, it } from "vitest";
import {
  buildClientMail,
  buildPendingEvent,
  buildStudioMail,
  parseRezerwacja,
  type Rezerwacja,
} from "./rezerwacja";
import { warsawInstant } from "./warsawTime";

const START = warsawInstant("2027-01-15", 16 * 60 + 45);
const END = warsawInstant("2027-01-15", 18 * 60 + 45);

const BODY = {
  imie: " Anna ",
  email: " anna@example.com ",
  telefon: " 535 520 745 ",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer"],
  wiadomosc: "Sesja produktowa",
  zgodaRegulamin: true,
  website: "",
  start: new Date(START).toISOString(),
  end: new Date(END).toISOString(),
};

const DATA: Rezerwacja = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: true,
  potrzeba: "Wynajem studia",
  dostarczamy: ["gafer"],
  wiadomosc: "Sesja produktowa",
  range: { start: START, end: END },
};

describe("parseRezerwacja", () => {
  it("zwraca oczyszczone dane i zakres", () => {
    expect(parseRezerwacja(BODY)).toEqual(DATA);
  });

  it.each([
    ["bez imienia", { imie: "  " }],
    ["z imieniem w kilku liniach", { imie: "Anna\nBcc: x@y.pl" }],
    ["z za długim imieniem", { imie: "a".repeat(101) }],
    ["bez e-maila", { email: "" }],
    ["z niepoprawnym e-mailem", { email: "anna@" }],
    ["z kilkoma adresami", { email: "anna@example.com,x@spam.pl" }],
    ["z nawiasami w adresie", { email: "a<b>@example.com" }],
    ["z cudzysłowem w adresie", { email: '"a"@example.com' }],
    ["z domeną bez kropki", { email: "anna@localhost" }],
    ["z niepoprawnym telefonem", { telefon: "123" }],
    ["bez akceptacji regulaminu", { zgodaRegulamin: false }],
    ["z nieznaną potrzebą", { potrzeba: "Catering" }],
    ["z nieznaną dodatkową usługą", { dostarczamy: ["gafer", "dron"] }],
    ["z za długą wiadomością", { wiadomosc: "a".repeat(3001) }],
    ["bez terminu", { start: undefined }],
    ["z niepoprawnym terminem", { end: "jutro" }],
    ["z danymi złego typu", { dostarczamy: "gafer" }],
  ])("odrzuca zgłoszenie %s", (_, change) => {
    expect(parseRezerwacja({ ...BODY, ...change })).toBeNull();
  });

  it("przyjmuje typowe adresy e-mail", () => {
    for (const email of ["a.b+studio@sub.example.co.uk", "ANNA_1@x-y.pl"]) {
      expect(parseRezerwacja({ ...BODY, email })?.email).toBe(email);
    }
  });

  it("odrzuca coś, co nie jest obiektem", () => {
    expect(parseRezerwacja(null)).toBeNull();
    expect(parseRezerwacja("x")).toBeNull();
  });
});

describe("buildPendingEvent", () => {
  const event = buildPendingEvent(DATA);

  it("ma tytuł oczekującej rezerwacji i status tentative", () => {
    expect(event.summary).toBe("[OCZEKUJE] Anna: Wynajem studia");
    expect(event.status).toBe("tentative");
  });

  it("trwa tyle, ile wynajem, bez buforu, w strefie Warszawy", () => {
    expect(event.start).toEqual({
      dateTime: "2027-01-15T15:45:00.000Z",
      timeZone: "Europe/Warsaw",
    });
    expect(event.end).toEqual({
      dateTime: "2027-01-15T17:45:00.000Z",
      timeZone: "Europe/Warsaw",
    });
  });

  it("oznacza wydarzenie jako oczekującą rezerwację ze strony", () => {
    expect(event.extendedProperties.private).toEqual({
      labbBooking: "1",
      labbStatus: "pending",
      clientName: "Anna",
      clientEmail: "anna@example.com",
      clientPhone: "535 520 745",
      phoneOk: "1",
      need: "Wynajem studia",
      extras: "gafer",
    });
  });

  it("zawiera w opisie wszystkie dane z formularza", () => {
    for (const text of [
      "pt 15.01, 16:45–18:45 (2 h)",
      "Anna",
      "anna@example.com",
      "535 520 745",
      "TAK",
      "Wynajem studia",
      "[x] Przeszkolony oświetleniowiec",
      "[ ] Scenografia pod zamówienie",
      "Sesja produktowa",
    ]) {
      expect(event.description).toContain(text);
    }
  });
});

describe("maile", () => {
  it("mail do studia ma termin w temacie i wszystkie dane klienta", () => {
    const mail = buildStudioMail(DATA, "https://calendar.google.com/e/1");

    expect(mail.subject).toBe(
      "Nowa rezerwacja (oczekuje): Anna, pt 15.01, 16:45–18:45 (2 h)",
    );
    expect(mail.text).toContain("535 520 745");
    expect(mail.text).toContain("Sesja produktowa");
    expect(mail.text).toContain("https://calendar.google.com/e/1");
    expect(mail.text).not.toContain("ZATWIERDZANIE");
  });

  it("oba maile mają też wersję HTML z formatki", () => {
    expect(buildStudioMail(DATA).html).toMatch(/^<!DOCTYPE html>/);
    expect(buildClientMail(DATA).html).toMatch(/^<!DOCTYPE html>/);
  });

  it("mail do klienta potwierdza przyjęcie zgłoszenia i termin", () => {
    const mail = buildClientMail(DATA);

    expect(mail.subject).toBe(
      "LABB Studio: otrzymaliśmy zgłoszenie rezerwacji",
    );
    expect(mail.text).toContain("Anna");
    expect(mail.text).toContain("pt 15.01, 16:45–18:45 (2 h)");
    expect(mail.text).toContain("czeka na potwierdzenie");
  });
});
