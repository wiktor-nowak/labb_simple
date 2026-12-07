import { describe, expect, it } from "vitest";
import { INCLUDED_EQUIPMENT, INCLUDED_EQUIPMENT_LABELS } from "./equipment";

describe("INCLUDED_EQUIPMENT", () => {
  it("każdy Equipment Item ma własny Cutout", () => {
    const files = INCLUDED_EQUIPMENT.map((item) => item.cutoutFile);
    expect(new Set(files).size).toBe(files.length);
  });

  it("każdy Equipment Item ma dodatnią liczbę sztuk i uzupełnione nazwy", () => {
    for (const item of INCLUDED_EQUIPMENT) {
      expect(item.quantity, item.listName).toBeGreaterThanOrEqual(1);
      expect(item.listName.trim(), item.cutoutFile).not.toBe("");
      expect(item.brand.trim(), item.cutoutFile).not.toBe("");
      expect(item.model.trim(), item.cutoutFile).not.toBe("");
    }
  });
});

describe("INCLUDED_EQUIPMENT_LABELS", () => {
  it("ma jedną etykietę na Equipment Item, w tej samej kolejności", () => {
    expect(INCLUDED_EQUIPMENT_LABELS).toHaveLength(INCLUDED_EQUIPMENT.length);
    INCLUDED_EQUIPMENT.forEach((item, index) => {
      expect(INCLUDED_EQUIPMENT_LABELS[index]).toContain(item.listName);
    });
  });

  it("dopisuje liczbę sztuk tylko gdy jest ich więcej niż jedna", () => {
    INCLUDED_EQUIPMENT.forEach((item, index) => {
      const label = INCLUDED_EQUIPMENT_LABELS[index];
      expect(label).toBe(
        item.quantity > 1
          ? `${item.listName} x${item.quantity}`
          : item.listName,
      );
    });
  });
});
