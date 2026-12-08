import { describe, expect, it } from "vitest";
import {
  SLOTS_PER_DAY,
  formatRange,
  selectionToRange,
  slotLabel,
} from "./bookingSelection";
import { warsawInstant } from "./warsawTime";

const DAY = "2027-01-15"; // piątek
const at = (h: number, m = 0, date = DAY) => warsawInstant(date, h * 60 + m);
/** Cell starting at h:m on DAY. */
const c = (h: number, m = 0) => ({ date: DAY, slot: (h - 8) * 4 + m / 15 });

describe("siatka dnia", () => {
  it("ma 56 kwadransów od 8:00 do 22:00", () => {
    expect(SLOTS_PER_DAY).toBe(56);
    expect(slotLabel(0)).toBe("8:00");
    expect(slotLabel(1)).toBe("8:15");
    expect(slotLabel(55)).toBe("21:45");
  });
});

describe("selectionToRange", () => {
  it("jedno pole daje godzinę od jego początku", () => {
    expect(selectionToRange(c(16, 45), c(16, 45))).toEqual({
      start: at(16, 45),
      end: at(17, 45),
    });
  });

  it("w dół: początek zostaje, koniec zaokrąglony w górę do pełnych godzin", () => {
    // 16:45 … pole 18:15–18:30 → 1 h 45 min → 2 h
    expect(selectionToRange(c(16, 45), c(18, 15))).toEqual({
      start: at(16, 45),
      end: at(18, 45),
    });
  });

  it("dokładnie pełne godziny nie są wydłużane", () => {
    // 16:45 … pole 18:30–18:45 → 2 h
    expect(selectionToRange(c(16, 45), c(18, 30))).toEqual({
      start: at(16, 45),
      end: at(18, 45),
    });
  });

  it("w górę: koniec pola startowego zostaje, początek cofnięty do pełnych godzin", () => {
    // pole 18:30–18:45 … w górę do 17:00 → 1 h 45 min → 2 h, 16:45–18:45
    expect(selectionToRange(c(18, 30), c(17, 0))).toEqual({
      start: at(16, 45),
      end: at(18, 45),
    });
  });
});

describe("selectionToRange przy granicach godzin otwarcia", () => {
  it("przesuwa wynajem kończący się po 22:00 tak, by kończył się o 22:00", () => {
    expect(selectionToRange(c(21, 30), c(21, 30))).toEqual({
      start: at(21),
      end: at(22),
    });
  });

  it("przesuwa wynajem zaczynający się przed 8:00 tak, by zaczynał się o 8:00", () => {
    // pole 8:15–8:30 … w górę do 8:00 → 1 h kończąca się 8:30 → 8:00–9:00
    expect(selectionToRange(c(8, 15), c(8, 0))).toEqual({
      start: at(8),
      end: at(9),
    });
  });
});

describe("formatRange", () => {
  it("pokazuje dzień tygodnia, datę, godziny i czas trwania", () => {
    expect(formatRange({ start: at(14), end: at(17) })).toBe(
      "pt 15.01, 14:00–17:00 (3 h)",
    );
  });

  it("pokazuje niepełne godziny w minutach", () => {
    expect(formatRange({ start: at(8, 30), end: at(10) })).toBe(
      "pt 15.01, 8:30–10:00 (1 h 30 min)",
    );
  });

  it("liczy godziny po polsku także latem", () => {
    expect(
      formatRange({
        start: at(9, 0, "2027-07-04"),
        end: at(10, 0, "2027-07-04"),
      }),
    ).toBe("nd 04.07, 9:00–10:00 (1 h)");
  });
});
