import { describe, expect, it } from "vitest";
import { absoluteUrl, siteUrl } from "./site";

describe("siteUrl", () => {
  it("usa o BETTER_AUTH_URL sem a barra final", () => {
    expect(siteUrl({ BETTER_AUTH_URL: "https://pasterstick.com.br/" })).toBe(
      "https://pasterstick.com.br",
    );
  });

  it("cai no localhost sem a variável", () => {
    expect(siteUrl({})).toBe("http://localhost:3000");
  });
});

describe("absoluteUrl", () => {
  it.each([
    ["/adesivos/gato", "https://ps.com.br/adesivos/gato"],
    ["adesivos", "https://ps.com.br/adesivos"],
    ["https://cdn.ps.com.br/a.webp", "https://cdn.ps.com.br/a.webp"],
  ])("%s → %s", (path, url) => {
    expect(absoluteUrl(path, "https://ps.com.br")).toBe(url);
  });
});
