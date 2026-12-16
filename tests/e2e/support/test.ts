import { test as base, expect } from "@playwright/test";

/**
 * `test` de todos os E2E: reprova o teste em que o navegador bloqueou algo
 * pela CSP (script sem nonce nas páginas sensíveis, origem nova esquecida
 * em security-headers.ts). O bloqueio é silencioso para quem usa o site.
 */
export const test = base.extend<{ cspViolations: void }>({
  cspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on("console", (message) => {
        if (/Content Security Policy/i.test(message.text())) {
          violations.push(`${page.url()}: ${message.text()}`);
        }
      });
      await use();
      expect(violations, "violações de CSP").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
