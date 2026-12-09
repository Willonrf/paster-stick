import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip";

describe("clientIp", () => {
  it("prefere x-real-ip, depois o primeiro do x-forwarded-for", () => {
    expect(
      clientIp(
        new Headers({ "x-real-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" }),
      ),
    ).toBe("1.1.1.1");
    expect(
      clientIp(new Headers({ "x-forwarded-for": "3.3.3.3, 10.0.0.1" })),
    ).toBe("3.3.3.3");
    expect(clientIp(new Headers())).toBe("desconhecido");
  });
});
