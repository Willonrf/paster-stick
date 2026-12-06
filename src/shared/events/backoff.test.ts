import { describe, expect, it } from "vitest";
import { retryDelayMs } from "./backoff";

describe("retryDelayMs", () => {
  it("dobra a cada tentativa até o teto", () => {
    expect([1, 2, 3, 4].map((n) => retryDelayMs(n))).toEqual([
      1_000, 2_000, 4_000, 8_000,
    ]);
    expect(retryDelayMs(30)).toBe(3_600_000);
    expect(retryDelayMs(3, 100, 250)).toBe(250);
  });

  it("rejeita tentativas inválidas", () => {
    expect(() => retryDelayMs(0)).toThrow(RangeError);
    expect(() => retryDelayMs(1.5)).toThrow(RangeError);
  });
});
