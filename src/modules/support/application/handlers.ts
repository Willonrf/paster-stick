import type { EntityManager } from "typeorm";
import type { EventHandler } from "@/shared/events";

/** Payload de `usuario.anonimizado` v1 (publicado pelo módulo identity). */
interface UsuarioAnonimizadoV1 {
  userId: string;
  anonymizedEmail: string;
}

/** LGPD: os chamados da conta excluída ficam sem o nome e o e-mail. */
export function makeSupportHandlers(deps: {
  anonymizeCustomerTickets: (
    manager: EntityManager,
    customerId: string,
    anonymizedEmail: string,
  ) => Promise<void>;
}): EventHandler<UsuarioAnonimizadoV1>[] {
  return [
    {
      name: "support.anonimiza_chamados",
      eventType: "usuario.anonimizado",
      async handle(event, manager) {
        if (event.version !== 1) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
        const { userId, anonymizedEmail } = event.payload;
        await deps.anonymizeCustomerTickets(manager, userId, anonymizedEmail);
      },
    },
  ];
}
