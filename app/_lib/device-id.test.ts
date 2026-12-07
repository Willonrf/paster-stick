import { describe, expect, it } from "vitest";
import { parseDeviceId } from "./device-id";

describe("parseDeviceId", () => {
  it("aceita o id do security.js e descarta o resto", () => {
    expect(parseDeviceId("armor.4294abc.f5af0d8a")).toBe(
      "armor.4294abc.f5af0d8a",
    );
    expect(parseDeviceId("")).toBeNull();
    expect(parseDeviceId(null)).toBeNull();
    expect(parseDeviceId("a\r\nX-Injetado: 1")).toBeNull();
    expect(parseDeviceId("x".repeat(513))).toBeNull();
  });
});
