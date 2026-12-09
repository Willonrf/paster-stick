import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "./security-headers";

describe("cabeçalhos de segurança", () => {
  it("CSP fecha o resto e libera só Mercado Pago e R2", () => {
    const csp = contentSecurityPolicy({ dev: false });
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toMatch(/script-src [^;]*https:\/\/sdk\.mercadopago\.com/);
    expect(csp).toMatch(
      /connect-src [^;]*https:\/\/\*\.r2\.cloudflarestorage\.com/,
    );
    expect(csp).not.toContain("unsafe-eval");
  });

  it("no desenvolvimento libera eval (React Refresh)", () => {
    expect(contentSecurityPolicy({ dev: true })).toContain("'unsafe-eval'");
  });

  it("HSTS, nosniff e anti-iframe", () => {
    const headers = Object.fromEntries(
      securityHeaders({ dev: false }).map((h) => [h.key, h.value]),
    );
    expect(headers["Strict-Transport-Security"]).toMatch(/max-age=63072000/);
    expect(headers["X-Content-Type-Options"]).toBe("nosniff");
    expect(headers["X-Frame-Options"]).toBe("DENY");
  });

  it("arquivos do lote podem abrir num iframe do próprio site", () => {
    const headers = Object.fromEntries(
      securityHeaders({ dev: false, framedBySelf: true }).map((h) => [
        h.key,
        h.value,
      ]),
    );
    expect(headers["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(headers["Content-Security-Policy"]).toContain(
      "frame-ancestors 'self'",
    );
  });
});
