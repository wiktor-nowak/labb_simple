import { describe, expect, it } from "vitest";
import {
  linkParams,
  manageLinks,
  manageUrl,
  verifyLink,
  type LinkClaims,
} from "./bookingLink";

const SECRET = "s".repeat(32);
const CLAIMS: LinkClaims = {
  id: "evt123",
  role: "studio",
  exp: Date.parse("2027-01-15T17:45:00Z"),
};
const BEFORE = Date.parse("2027-01-14T10:00:00Z");

/** The link's query as the page receives it. */
function query(claims = CLAIMS, secret = SECRET) {
  return Object.fromEntries(new URLSearchParams(linkParams(claims, secret)));
}

describe("podpisane linki do zarządzania rezerwacją", () => {
  it("przyjmuje link, który sami podpisaliśmy", () => {
    expect(verifyLink(query(), SECRET, BEFORE)).toEqual(CLAIMS);
  });

  it("odróżnia link studia od linku klienta", () => {
    const client = { ...CLAIMS, role: "klient" as const };
    expect(verifyLink(query(client), SECRET, BEFORE)).toEqual(client);
  });

  it.each([
    ["zmienionym id", { id: "evt999" }],
    ["zmienioną rolą (klient udaje studio)", { r: "studio" }],
    [
      "przedłużoną ważnością",
      { exp: String(Math.floor(CLAIMS.exp / 1000) + 3600) },
    ],
    ["zmienionym podpisem", { sig: "0".repeat(64) }],
    ["podpisem złej długości", { sig: "abc" }],
    ["bez podpisu", { sig: undefined }],
    ["nieznaną rolą", { r: "admin" }],
  ])("odrzuca link ze %s", (_, change) => {
    const base = query({ ...CLAIMS, role: "klient" });
    const tampered = { ...base, ...change };
    expect(verifyLink(tampered, SECRET, BEFORE)).toBeNull();
  });

  it("odrzuca link podpisany innym kluczem", () => {
    expect(
      verifyLink(query(CLAIMS, "x".repeat(32)), SECRET, BEFORE),
    ).toBeNull();
  });

  it("wygasa wraz z końcem rezerwacji", () => {
    expect(verifyLink(query(), SECRET, CLAIMS.exp - 1)).toEqual(CLAIMS);
    expect(verifyLink(query(), SECRET, CLAIMS.exp)).toBeNull();
  });

  it("ignoruje parametry w formie tablic (np. ?id=a&id=b)", () => {
    expect(
      verifyLink({ ...query(), id: ["evt123", "x"] }, SECRET, BEFORE),
    ).toBeNull();
  });

  it("buduje pełny adres strony zarządzania", () => {
    const url = new URL(manageUrl("https://labbstudio.pl", CLAIMS, SECRET));
    expect(url.origin + url.pathname).toBe(
      "https://labbstudio.pl/rezerwacja/zarzadzaj",
    );
    expect(
      verifyLink(Object.fromEntries(url.searchParams), SECRET, BEFORE),
    ).toEqual(CLAIMS);
  });
});

describe("manageLinks", () => {
  const ENV = { BOOKING_SECRET: SECRET, SITE_URL: "http://localhost:3000" };
  const RANGE = { start: CLAIMS.exp - 7_200_000, end: CLAIMS.exp };

  it("buduje link studia i link klienta, ważne do końca dnia rezerwacji", () => {
    const links = manageLinks("evt123", RANGE, ENV);
    const claims = (url: string) =>
      verifyLink(Object.fromEntries(new URL(url).searchParams), SECRET, BEFORE);

    expect(links?.studio).toMatch(
      /^http:\/\/localhost:3000\/rezerwacja\/zarzadzaj\?/,
    );
    // Rezerwacja 15.01 → ważny do północy 15/16.01 w Warszawie.
    const exp = Date.parse("2027-01-15T23:00:00Z");
    expect(claims(links!.studio)).toEqual({ ...CLAIMS, exp });
    expect(claims(links!.klient)).toEqual({ ...CLAIMS, exp, role: "klient" });
  });

  it("po zmianie terminu nowy link liczy ważność od nowego dnia", () => {
    const day = 86_400_000;
    const links = manageLinks(
      "evt123",
      { start: RANGE.start + 30 * day, end: RANGE.end + 30 * day },
      ENV,
    );
    const exp = Number(new URL(links!.klient).searchParams.get("exp")) * 1000;

    // 14.02 → do północy 14/15.02 w Warszawie.
    expect(exp).toBe(Date.parse("2027-02-14T23:00:00Z"));
  });

  it("w czasie letnim wygasa o północy czasu letniego", () => {
    const links = manageLinks(
      "evt123",
      {
        start: Date.parse("2027-07-10T14:00:00Z"),
        end: Date.parse("2027-07-10T16:00:00Z"),
      },
      ENV,
    );
    const exp = Number(new URL(links!.studio).searchParams.get("exp")) * 1000;

    // 10.07 → do północy 10/11.07 w Warszawie (UTC+2).
    expect(exp).toBe(Date.parse("2027-07-10T22:00:00Z"));
  });

  it("bez konfiguracji zwraca null (maile idą bez linków)", () => {
    expect(manageLinks("evt123", RANGE, { SITE_URL: ENV.SITE_URL })).toBeNull();
    expect(manageLinks("evt123", RANGE, { BOOKING_SECRET: SECRET })).toBeNull();
  });
});
