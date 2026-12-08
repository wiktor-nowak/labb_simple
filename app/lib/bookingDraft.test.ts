import { describe, expect, it } from "vitest";
import {
  DRAFT_TTL_MS,
  clearDraft,
  clearRange,
  loadDraft,
  loadRange,
  saveDraft,
  saveRange,
  type BookingDraft,
} from "./bookingDraft";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, String(value)),
  };
}

const DRAFT: BookingDraft = {
  imie: "Anna",
  email: "anna@example.com",
  telefon: "535 520 745",
  zgodaTelefon: false,
  potrzeba: "Wynajem sprzętu",
  dostarczamy: ["gafer"],
  wiadomosc: "Sesja",
};

describe("szkic formularza rezerwacji", () => {
  it("odczytuje zapisany szkic", () => {
    const storage = memoryStorage();
    saveDraft(DRAFT, 1000, storage);
    expect(loadDraft(2000, storage)).toEqual(DRAFT);
  });

  it("przechowuje szkic przez 2 dni", () => {
    expect(DRAFT_TTL_MS).toBe(2 * 24 * 60 * 60_000);
    const storage = memoryStorage();
    saveDraft(DRAFT, 0, storage);

    expect(loadDraft(DRAFT_TTL_MS - 1, storage)).toEqual(DRAFT);
    expect(loadDraft(DRAFT_TTL_MS, storage)).toBeNull();
  });

  it("każdy zapis przedłuża ważność", () => {
    const storage = memoryStorage();
    saveDraft(DRAFT, 0, storage);
    saveDraft(DRAFT, DRAFT_TTL_MS - 1, storage);
    expect(loadDraft(DRAFT_TTL_MS + 1, storage)).toEqual(DRAFT);
  });

  it("nie zapisuje pól spoza szkicu (np. zgody)", () => {
    const storage = memoryStorage();
    saveDraft({ ...DRAFT, zgodaRegulamin: true } as BookingDraft, 0, storage);
    expect(loadDraft(1, storage)).not.toHaveProperty("zgodaRegulamin");
  });

  it("clearDraft usuwa szkic", () => {
    const storage = memoryStorage();
    saveDraft(DRAFT, 0, storage);
    clearDraft(storage);
    expect(loadDraft(1, storage)).toBeNull();
  });

  it("ignoruje uszkodzone dane", () => {
    const storage = memoryStorage();
    storage.setItem("labb-booking-draft", "{nie json");
    expect(loadDraft(1, storage)).toBeNull();
    storage.setItem(
      "labb-booking-draft",
      JSON.stringify({ savedAt: 0, value: { imie: 5 } }),
    );
    expect(loadDraft(1, storage)).toBeNull();
  });

  it("nie rzuca, gdy pamięć przeglądarki jest niedostępna", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;

    expect(() => saveDraft(DRAFT, 0, broken)).not.toThrow();
    expect(loadDraft(0, broken)).toBeNull();
    expect(() => clearDraft(broken)).not.toThrow();
  });
});

describe("zapamiętany termin", () => {
  const RANGE = { start: 1_000_000, end: 4_600_000 };

  it("odczytuje zapisany zakres", () => {
    const storage = memoryStorage();
    saveRange(RANGE, 1000, storage);
    expect(loadRange(2000, storage)).toEqual(RANGE);
  });

  it("przechowuje zakres przez 2 dni, osobno od szkicu", () => {
    const storage = memoryStorage();
    saveRange(RANGE, 0, storage);
    saveDraft(DRAFT, 0, storage);
    clearDraft(storage);

    expect(loadRange(DRAFT_TTL_MS - 1, storage)).toEqual(RANGE);
    expect(loadRange(DRAFT_TTL_MS, storage)).toBeNull();
  });

  it("clearRange usuwa zakres", () => {
    const storage = memoryStorage();
    saveRange(RANGE, 0, storage);
    clearRange(storage);
    expect(loadRange(1, storage)).toBeNull();
  });

  it("ignoruje uszkodzone dane i niedostępną pamięć", () => {
    const storage = memoryStorage();
    storage.setItem(
      "labb-booking-range",
      JSON.stringify({ savedAt: 0, value: { start: "x", end: 5 } }),
    );
    expect(loadRange(1, storage)).toBeNull();

    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;
    expect(() => saveRange(RANGE, 0, broken)).not.toThrow();
    expect(loadRange(0, broken)).toBeNull();
    expect(() => clearRange(broken)).not.toThrow();
  });
});
