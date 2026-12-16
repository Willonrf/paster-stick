import { describe, expect, it } from "vitest";
import {
  environmentOf,
  releaseOf,
  scrubEvent,
  withoutQuery,
} from "./telemetry";

describe("versão e ambiente", () => {
  it("usa o commit da Vercel no site e o do Render no worker", () => {
    expect(releaseOf({ VERCEL_GIT_COMMIT_SHA: "abc" })).toBe("abc");
    expect(releaseOf({ RENDER_GIT_COMMIT: "def" })).toBe("def");
    expect(releaseOf({ NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: "ghi" })).toBe("ghi");
    expect(
      releaseOf({ SENTRY_RELEASE: "x", VERCEL_GIT_COMMIT_SHA: "abc" }),
    ).toBe("x");
    expect(releaseOf({})).toBeUndefined();
    expect(releaseOf({ VERCEL_GIT_COMMIT_SHA: "" })).toBeUndefined();
  });

  it("preview da Vercel é preview; o worker segue o NODE_ENV", () => {
    expect(
      environmentOf({ VERCEL_ENV: "preview", NODE_ENV: "production" }),
    ).toBe("preview");
    expect(environmentOf({ NEXT_PUBLIC_VERCEL_ENV: "production" })).toBe(
      "production",
    );
    expect(environmentOf({ NODE_ENV: "production" })).toBe("production");
    expect(
      environmentOf({ SENTRY_ENVIRONMENT: "teste", NODE_ENV: "production" }),
    ).toBe("teste");
    expect(environmentOf({})).toBe("development");
  });
});

describe("limpeza dos eventos do Sentry", () => {
  it("tira a query string, que pode levar o token", () => {
    expect(withoutQuery("https://x.com/redefinir-senha?token=abc")).toBe(
      "https://x.com/redefinir-senha",
    );
    expect(withoutQuery("/conta#topo")).toBe("/conta");
    expect(withoutQuery("/adesivos")).toBe("/adesivos");
  });

  it("nenhuma chave sensível nem e-mail sobrevive", () => {
    const event = scrubEvent({
      message: "falhou para ana@exemplo.com.br",
      user: { id: "u-1", email: "ana@exemplo.com", ip_address: "1.2.3.4" },
      request: {
        url: "https://pasterstick.com.br/redefinir-senha?token=segredo",
        query_string: "token=segredo",
        cookies: { session: "s" },
        data: { password: "123" },
        headers: {
          Cookie: "a=b",
          Authorization: "Bearer x",
          "User-Agent": "Chrome",
        },
      },
      extra: {
        eventId: "e-1",
        nested: { pixKey: "chave", customerEmail: "b@c.com", total: 10 },
        list: [{ documentNumber: "123" }],
      },
      contexts: { order: { cpf: "1", number: 1042 } },
      exception: { values: [{ value: "Usuário c@d.io não existe" }] },
      breadcrumbs: [
        {
          message: "clique",
          data: { from: "/a?token=1", to: "/b?x=2", url: "/c?d=3" },
        },
      ],
    });
    const text = JSON.stringify(event);
    for (const leaked of [
      "@exemplo",
      "b@c.com",
      "c@d.io",
      "1.2.3.4",
      "segredo",
      "chave",
      "Bearer",
      "a=b",
      "123",
      "token=",
    ]) {
      expect(text).not.toContain(leaked);
    }
    expect(event.user).toEqual({ id: "u-1" });
    expect(event.request?.headers?.["User-Agent"]).toBe("Chrome");
    expect(event.extra?.eventId).toBe("e-1");
    expect(event.contexts).toEqual({
      order: { cpf: "[omitido]", number: 1042 },
    });
    expect(event.breadcrumbs?.[0].data).toEqual({
      from: "/a",
      to: "/b",
      url: "/c",
    });
  });

  it("usuário sem id vira vazio", () => {
    const event = { user: { email: "a@b.com" } as { id?: string } };
    expect(scrubEvent(event).user).toEqual({});
  });
});
