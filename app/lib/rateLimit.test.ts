import { describe, expect, it } from "vitest";
import { createRateLimiter } from "./rateLimit";

const HOUR = 60 * 60_000;

describe("createRateLimiter", () => {
  it("przepuszcza limit prób, a kolejną w tym samym oknie blokuje", () => {
    const limiter = createRateLimiter({ limit: 3, windowMs: HOUR });

    expect([1, 2, 3, 4].map(() => limiter.hit("1.2.3.4", 0))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it("liczy osobno dla każdego klucza", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: HOUR });

    expect(limiter.hit("a", 0)).toBe(true);
    expect(limiter.hit("b", 0)).toBe(true);
    expect(limiter.hit("a", 0)).toBe(false);
  });

  it("po upływie okna znów przepuszcza", () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: HOUR });

    expect(limiter.hit("a", 0)).toBe(true);
    expect(limiter.hit("a", HOUR - 1)).toBe(false);
    expect(limiter.hit("a", HOUR)).toBe(true);
  });
});
