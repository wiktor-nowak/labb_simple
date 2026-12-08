import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  startOfWeek,
  warsawDate,
  warsawInstant,
  warsawMinutes,
  weekdayIndex,
} from "./warsawTime";

const at = (iso: string) => new Date(iso).getTime();

describe("warsawInstant", () => {
  it("zimą liczy czas polski jako UTC+1", () => {
    expect(warsawInstant("2027-01-15", 14 * 60)).toBe(
      at("2027-01-15T13:00:00Z"),
    );
  });

  it("latem liczy czas polski jako UTC+2", () => {
    expect(warsawInstant("2027-07-15", 14 * 60)).toBe(
      at("2027-07-15T12:00:00Z"),
    );
  });

  it("w dniu przejścia na czas letni (ostatnia niedziela marca)", () => {
    expect(warsawInstant("2027-03-28", 8 * 60)).toBe(
      at("2027-03-28T06:00:00Z"),
    );
    expect(warsawInstant("2027-03-28", 0)).toBe(at("2027-03-27T23:00:00Z"));
  });

  it("w dniu powrotu na czas zimowy (ostatnia niedziela października)", () => {
    expect(warsawInstant("2027-10-31", 8 * 60)).toBe(
      at("2027-10-31T07:00:00Z"),
    );
    expect(warsawInstant("2027-10-31", 0)).toBe(at("2027-10-30T22:00:00Z"));
  });

  it("23:00 i 24:00 (północ następnego dnia)", () => {
    expect(warsawInstant("2027-01-15", 23 * 60)).toBe(
      at("2027-01-15T22:00:00Z"),
    );
    expect(warsawInstant("2027-01-15", 24 * 60)).toBe(
      warsawInstant("2027-01-16", 0),
    );
  });
});

describe("warsawDate / warsawMinutes", () => {
  it("zwracają datę i minutę dnia w Warszawie, nie w UTC", () => {
    const ms = at("2027-07-15T22:30:00Z"); // 16.07, 00:30 w Warszawie
    expect(warsawDate(ms)).toBe("2027-07-16");
    expect(warsawMinutes(ms)).toBe(30);
  });

  it("są odwrotnością warsawInstant także w dni zmiany czasu", () => {
    for (const date of ["2027-03-28", "2027-10-31", "2027-12-31"]) {
      const ms = warsawInstant(date, 22 * 60 + 30);
      expect(warsawDate(ms)).toBe(date);
      expect(warsawMinutes(ms)).toBe(22 * 60 + 30);
    }
  });
});

describe("operacje na dacie kalendarzowej", () => {
  it("addDays przechodzi przez koniec miesiąca i roku", () => {
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("addMonths przycina dzień do długości miesiąca", () => {
    expect(addMonths("2027-11-30", 3)).toBe("2028-02-29");
    expect(addMonths("2027-01-15", 3)).toBe("2027-04-15");
  });

  it("weekdayIndex liczy od poniedziałku (0) do niedzieli (6)", () => {
    expect(weekdayIndex("2027-01-11")).toBe(0);
    expect(weekdayIndex("2027-01-17")).toBe(6);
  });

  it("startOfWeek zwraca poniedziałek tygodnia", () => {
    expect(startOfWeek("2027-01-17")).toBe("2027-01-11");
    expect(startOfWeek("2027-01-11")).toBe("2027-01-11");
  });
});
