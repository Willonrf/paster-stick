import { describe, expect, it } from "vitest";
import {
  FUNNEL_STEPS,
  formatRate,
  funnelDay,
  funnelReport,
  isCountedView,
  periodFirstDay,
} from "./funnel";

const CHROME =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";
const headers =
  (values: Record<string, string>) =>
  (name: string): string | null =>
    values[name] ?? null;

describe("isCountedView", () => {
  it("conta a visita de uma pessoa, inclusive a navegação pelo site", () => {
    expect(isCountedView(headers({ "user-agent": CHROME }))).toBe(true);
    expect(isCountedView(headers({ "user-agent": CHROME, rsc: "1" }))).toBe(
      true,
    );
  });

  it("não conta pré-busca, nova renderização de action nem pedido sem navegador", () => {
    for (const extra of <Record<string, string>[]>[
      { "next-action": "abc123" },
      { "next-router-prefetch": "1" },
      { purpose: "prefetch" },
      { "sec-purpose": "prefetch;prerender" },
    ]) {
      expect(isCountedView(headers({ "user-agent": CHROME, ...extra }))).toBe(
        false,
      );
    }
    expect(isCountedView(headers({}))).toBe(false);
  });

  it("não conta robôs, monitores e ferramentas", () => {
    for (const agent of [
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (Linux; Android 11) Chrome/120 Mobile Safari/537.36 Chrome-Lighthouse",
      "Better Stack Better Uptime Bot Mozilla/5.0",
      "facebookexternalhit/1.1",
      "curl/8.5.0",
      "python-requests/2.31",
    ]) {
      expect(isCountedView(headers({ "user-agent": agent })), agent).toBe(
        false,
      );
    }
  });
});

describe("funnelDay", () => {
  it("fecha o dia no horário de Brasília", () => {
    // 02:30 UTC de 28/12 ainda é 27/12 em São Paulo (UTC-3)
    expect(funnelDay(new Date("2026-12-28T02:30:00Z"))).toBe("2026-12-27");
    expect(funnelDay(new Date("2026-12-28T03:00:00Z"))).toBe("2026-12-28");
  });

  it("o período de 7 dias começa 6 dias antes de hoje", () => {
    const now = new Date("2026-12-27T15:00:00Z");
    expect(periodFirstDay(7, now)).toBe("2026-12-21");
    expect(periodFirstDay(1, now)).toBe("2026-12-27");
  });
});

describe("funnelReport", () => {
  it("dá a passagem de cada etapa sobre a anterior e a conversão total", () => {
    const report = funnelReport({
      produto_visto: 200,
      item_adicionado: 40,
      checkout_aberto: 20,
      pedido_criado: 10,
      pagamento_gerado: 10,
      pago: 8,
    });
    expect(report.rows.map((r) => r.step)).toEqual([...FUNNEL_STEPS]);
    expect(report.rows.map((r) => r.rate)).toEqual([
      null,
      0.2,
      0.5,
      0.5,
      1,
      0.8,
    ]);
    expect(report.rows[0]).toEqual({
      step: "produto_visto",
      label: "Produto visto",
      count: 200,
      rate: null,
    });
    expect(report.conversion).toBe(0.04);
  });

  it("sem base, a taxa fica vazia (nada de divisão por zero)", () => {
    const report = funnelReport({ item_adicionado: 3 });
    expect(report.rows.map((r) => r.count)).toEqual([0, 3, 0, 0, 0, 0]);
    expect(report.rows.map((r) => r.rate)).toEqual([
      null,
      null,
      0,
      null,
      null,
      null,
    ]);
    expect(report.conversion).toBeNull();
  });

  it("formata a taxa em porcentagem com uma casa", () => {
    expect(formatRate(0.04)).toBe("4,0%");
    expect(formatRate(1 / 3)).toBe("33,3%");
    expect(formatRate(null)).toBe("—");
  });
});
