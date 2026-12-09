import { describe, expect, it } from "vitest";
import { parsePeriod, periodStart } from "./dashboard";

describe("período do painel", () => {
  it.each([
    ["7", 7],
    ["90", 90],
    [["30", "7"], 30],
    [undefined, 30],
    ["15", 30],
    ["abc", 30],
  ])("%o → %i dias", (raw, days) => {
    expect(parsePeriod(raw)).toBe(days);
  });

  it("começa N dias antes de agora", () => {
    expect(periodStart(7, new Date("2026-12-09T12:00:00Z")).toISOString()).toBe(
      "2026-12-02T12:00:00.000Z",
    );
  });
});
