import { describe, expect, it } from "vitest";
import { isValidPhone, sanitizePhoneInput } from "./wynajem";

describe("sanitizePhoneInput", () => {
  it("usuwa litery i znaki inne niż cyfry i spacje", () => {
    expect(sanitizePhoneInput("53a5-520(745)")).toBe("535520745");
  });

  it("zachowuje plus tylko na początku numeru", () => {
    expect(sanitizePhoneInput("+48 535+520")).toBe("+48 535520");
  });

  it("usuwa spacje na początku, także zaraz po plusie", () => {
    expect(sanitizePhoneInput("   535")).toBe("535");
    expect(sanitizePhoneInput("+  48")).toBe("+48");
  });

  it("skleja wielokrotne spacje w jedną", () => {
    expect(sanitizePhoneInput("535   520  745")).toBe("535 520 745");
  });

  it("zwraca pusty tekst dla pustego wejścia", () => {
    expect(sanitizePhoneInput("")).toBe("");
  });
});

describe("isValidPhone", () => {
  it.each(["535520745", "535 520 745", "  535520745  "])(
    "przyjmuje polski 9-cyfrowy numer: %j",
    (phone) => {
      expect(isValidPhone(phone)).toBe(true);
    },
  );

  it.each(["+48535520745", "+48 535 520 745", "+12345678", "+123456789012345"])(
    "przyjmuje numer z kierunkowym (8–15 cyfr): %j",
    (phone) => {
      expect(isValidPhone(phone)).toBe(true);
    },
  );

  it.each([
    ["za krótki polski", "53552074"],
    ["za długi polski", "5355207450"],
    ["za krótki międzynarodowy", "+1234567"],
    ["za długi międzynarodowy", "+1234567890123456"],
    ["kierunkowy od zera", "+048535520745"],
    ["litery", "535abc745"],
    ["plus w środku", "535+520745"],
    ["pusty", ""],
  ])("odrzuca numer: %s", (_, phone) => {
    expect(isValidPhone(phone)).toBe(false);
  });
});
