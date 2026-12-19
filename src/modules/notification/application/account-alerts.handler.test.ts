import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vitest";
import type { DomainEvent } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import { makeAccountAlertHandlers } from "./account-alerts.handler";
import type { NotificationLog } from "./ports";

function setup() {
  const mailer = createMemoryMailer();
  const seen = new Set<string>();
  const log: NotificationLog = {
    async register(_manager, r) {
      const key = `${r.eventId}:${r.userId}:${r.template}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  };
  const handlers = makeAccountAlertHandlers({
    mailer,
    log,
    siteUrl: "https://loja.exemplo/",
  });
  const handle = (type: string, payload: object, version = 1) =>
    handlers
      .find((h) => h.eventType === type)!
      .handle(
        {
          id: "evento-1",
          type,
          version,
          aggregateId: "agregado",
          occurredAt: new Date(),
          payload,
        } as DomainEvent,
        {} as EntityManager,
      );
  return { mailer, handle };
}

describe("avisos de mudança na conta (AS3)", () => {
  it("avisa o artista da troca dos dados de repasse, uma vez por evento", async () => {
    const { mailer, handle } = setup();
    const payload = {
      artistId: "a1",
      userId: "u1",
      name: "Ana Traço",
      email: "ana@exemplo.com",
      pixKeyType: "TELEFONE",
      pixKey: "(11) •••••-5678",
    };
    await handle("artista.dados_repasse_alterados", payload);
    await handle("artista.dados_repasse_alterados", payload);
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0]).toMatchObject({
      to: "ana@exemplo.com",
      subject: "Os seus dados de repasse na Paster Stick foram alterados",
    });
    expect(mailer.sent[0].text).toContain("(11) •••••-5678");
    expect(mailer.sent[0].text).toContain(
      "https://loja.exemplo/esqueci-a-senha",
    );
  });

  it("recusa versão de evento que não conhece", async () => {
    const { handle } = setup();
    await expect(
      handle("usuario.senha_alterada", { userId: "u1" }, 2),
    ).rejects.toThrow("usuario.senha_alterada v2 não suportado");
  });
});
