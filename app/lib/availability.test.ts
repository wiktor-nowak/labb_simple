import { describe, expect, it } from "vitest";
import {
  firstBookableDate,
  lastBookableDate,
  toBusyIntervals,
  validateRange,
  type CalendarEvent,
  type Interval,
} from "./availability";
import { warsawInstant } from "./warsawTime";

const DAY = "2027-01-15";
const t = (hhmm: string, date = DAY) => {
  const [h, m] = hhmm.split(":").map(Number);
  return warsawInstant(date, h * 60 + m);
};
const range = (from: string, to: string, date = DAY): Interval => ({
  start: t(from, date),
  end: t(to, date),
});
const iso = (ms: number) => new Date(ms).toISOString();
const timed = (
  from: string,
  to: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  status: "confirmed",
  start: { dateTime: iso(t(from)) },
  end: { dateTime: iso(t(to)) },
  ...extra,
});
const allDay = (extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  start: { date: DAY },
  end: { date: "2027-01-16" },
  ...extra,
});
const WHOLE_DAY_BUSY = {
  start: t("23:00", "2027-01-14"),
  end: t("01:00", "2027-01-16"),
};

describe("toBusyIntervals", () => {
  it("dokłada godzinę buforu przed i po wydarzeniu (14–17 → 13–18)", () => {
    expect(toBusyIntervals([timed("14:00", "17:00")])).toEqual([
      range("13:00", "18:00"),
    ]);
  });

  it("czyta czas z przesunięciem strefy zapisanym przez Google", () => {
    const event: CalendarEvent = {
      start: { dateTime: "2027-01-15T14:00:00+01:00" },
      end: { dateTime: "2027-01-15T17:00:00+01:00" },
    };
    expect(toBusyIntervals([event])).toEqual([range("13:00", "18:00")]);
  });

  it("scala nakładające się i stykające przedziały, sortując po czasie", () => {
    const events = [
      timed("18:00", "20:00"), // 17–21, nakłada się na 13–18
      timed("10:00", "11:00"), // 9–12, osobno (przerwa 12–13)
      timed("14:00", "17:00"), // 13–18
      timed("22:00", "22:30"), // 21–23:30, styka się z 17–21
    ];
    expect(toBusyIntervals(events)).toEqual([
      range("09:00", "12:00"),
      range("13:00", "23:30"),
    ]);
  });

  it("pomija wydarzenia odwołane i oznaczone jako „dostępny”", () => {
    const events = [
      timed("10:00", "11:00", { status: "cancelled" }),
      timed("14:00", "15:00", { transparency: "transparent" }),
      timed("18:00", "19:00", { status: "tentative" }),
    ];
    expect(toBusyIntervals(events)).toEqual([range("17:00", "20:00")]);
  });

  it("wydarzenie całodniowe blokuje cały dzień (data końca jest wyłączna)", () => {
    expect(toBusyIntervals([allDay()])).toEqual([WHOLE_DAY_BUSY]);
  });

  it("wydarzenie całodniowe blokuje dzień, nawet oznaczone jako „dostępny” (domyślne w Google)", () => {
    expect(toBusyIntervals([allDay({ transparency: "transparent" })])).toEqual([
      WHOLE_DAY_BUSY,
    ]);
  });

  it("odwołane wydarzenie całodniowe niczego nie blokuje", () => {
    expect(toBusyIntervals([allDay({ status: "cancelled" })])).toEqual([]);
  });

  it("pomija wydarzenia bez czasu", () => {
    expect(toBusyIntervals([{ start: {}, end: {} }])).toEqual([]);
  });
});

describe("validateRange", () => {
  const NOW = t("09:00", "2027-01-10");
  const busy = toBusyIntervals([timed("14:00", "17:00")]); // 13–18

  it("przyjmuje poprawny zakres", () => {
    expect(validateRange(range("09:00", "12:00"), busy, NOW)).toEqual([]);
  });

  it("przyjmuje początek co 15 minut, gdy czas trwania to pełne godziny", () => {
    expect(validateRange(range("18:15", "20:15"), busy, NOW)).toEqual([]);
    expect(validateRange(range("10:45", "11:45"), busy, NOW)).toEqual([]);
  });

  it("odrzuca czas trwania niebędący pełnymi godzinami", () => {
    expect(validateRange(range("09:00", "10:30"), busy, NOW)).toEqual([
      "partial-hour",
    ]);
  });

  it("dopuszcza wspólną godzinę buforu: A 14–17 i B 18–20", () => {
    expect(validateRange(range("18:00", "20:00"), busy, NOW)).toEqual([]);
  });

  it("styk z zajętym przedziałem nie jest kolizją: B 8–13", () => {
    expect(validateRange(range("08:00", "13:00"), busy, NOW)).toEqual([]);
  });

  it("B 17:30–19:30 koliduje z buforem A", () => {
    expect(validateRange(range("17:30", "19:30"), busy, NOW)).toEqual([
      "overlap",
    ]);
  });

  it("zakres obejmujący cały zajęty przedział to kolizja", () => {
    expect(validateRange(range("08:00", "22:00"), busy, NOW)).toEqual([
      "overlap",
    ]);
  });

  it("przyjmuje granice godzin otwarcia 8:00 i 22:00", () => {
    expect(validateRange(range("08:00", "09:00"), [], NOW)).toEqual([]);
    expect(validateRange(range("21:00", "22:00"), [], NOW)).toEqual([]);
  });

  it.each([
    ["przed 8:00", "07:30", "09:30"],
    ["po 22:00", "21:30", "22:30"],
  ])("odrzuca zakres %s", (_, from, to) => {
    expect(validateRange(range(from, to), [], NOW)).toEqual(["outside-hours"]);
  });

  it("odrzuca zakres przechodzący na następny dzień", () => {
    const overnight = { start: t("22:00"), end: t("00:00", "2027-01-16") };
    expect(validateRange(overnight, [], NOW)).toEqual(["outside-hours"]);
  });

  it("30 min jest za krótkie, 60 min wystarcza", () => {
    expect(validateRange(range("10:00", "10:30"), [], NOW)).toEqual([
      "too-short",
    ]);
    expect(validateRange(range("10:00", "11:00"), [], NOW)).toEqual([]);
  });

  it("odrzuca pusty lub odwrócony zakres", () => {
    expect(validateRange(range("11:00", "10:00"), [], NOW)).toEqual([
      "too-short",
    ]);
  });

  it("odrzuca granice poza siatką 15 min (10:10)", () => {
    expect(validateRange(range("10:10", "11:10"), [], NOW)).toEqual([
      "off-grid",
    ]);
  });

  it("odrzuca termin na dziś, przyjmuje od jutra", () => {
    // NOW = 10.01, 9:00
    expect(
      validateRange(range("18:00", "19:00", "2027-01-10"), [], NOW),
    ).toEqual(["too-soon"]);
    expect(
      validateRange(range("08:00", "09:00", "2027-01-11"), [], NOW),
    ).toEqual([]);
  });

  it("odrzuca termin, który już minął", () => {
    expect(
      validateRange(range("10:00", "11:00", "2027-01-05"), [], NOW),
    ).toEqual(["too-soon"]);
  });

  it("przyjmuje ostatni dzień horyzontu, odrzuca następny", () => {
    // NOW = 10.01 → ostatni dzień rezerwacji 10.04
    expect(
      validateRange(range("10:00", "12:00", "2027-04-10"), [], NOW),
    ).toEqual([]);
    expect(
      validateRange(range("10:00", "12:00", "2027-04-11"), [], NOW),
    ).toEqual(["beyond-horizon"]);
  });

  it("działa w dniu zmiany czasu (ostatnia niedziela marca)", () => {
    const busyDst = toBusyIntervals([
      {
        start: { dateTime: "2027-03-28T14:00:00+02:00" },
        end: { dateTime: "2027-03-28T17:00:00+02:00" },
      },
    ]);
    const now = t("09:00", "2027-03-01");
    expect(
      validateRange(range("18:00", "20:00", "2027-03-28"), busyDst, now),
    ).toEqual([]);
    expect(
      validateRange(range("17:30", "19:30", "2027-03-28"), busyDst, now),
    ).toEqual(["overlap"]);
  });
});

describe("granice rezerwacji", () => {
  it("pierwszy dzień rezerwacji to jutro, liczone w Warszawie", () => {
    // 31.12, 23:30 UTC to już 1.01 w Warszawie
    expect(firstBookableDate(Date.parse("2027-12-31T23:30:00Z"))).toBe(
      "2028-01-02",
    );
  });

  it("ostatni to ta sama data 3 miesiące później, liczona w Warszawie", () => {
    // 30.11, 23:30 UTC to już 1.12 w Warszawie
    expect(lastBookableDate(Date.parse("2027-11-30T23:30:00Z"))).toBe(
      "2028-03-01",
    );
  });
});
