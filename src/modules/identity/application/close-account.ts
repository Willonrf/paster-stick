import type { EntityManager } from "typeorm";
import type { EventBus } from "@/shared/events";
import { authorize, requireRecentLogin } from "../domain/access";
import {
  ANONYMIZED_NAME,
  AccountError,
  anonymizedEmail,
  closeAccountBlocker,
  confirmsEmail,
} from "../domain/account";
import type { CurrentUser } from "../domain/roles";
import { USUARIO_ANONIMIZADO, type UsuarioAnonimizadoV1 } from "../events";
import type { AccountRepository, RecordAuditLog } from "./ports";

/**
 * Exclusão da conta pela própria pessoa (LGPD, art. 18): anonimiza em vez de
 * apagar, porque pedidos, notas e extratos ficam por obrigação legal.
 */
export function makeCloseAccount(deps: {
  repository: AccountRepository;
  /** Pedidos ainda em andamento (ordering)? */
  hasOpenOrders: (userId: string) => Promise<boolean>;
  events: EventBus;
  recordAuditLog: RecordAuditLog;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const now = deps.now ?? (() => new Date());
  return async (actor: CurrentUser, input: { confirmEmail: string }) => {
    authorize(actor, "conta");
    // Irreversível: sessão esquecida aberta não basta para excluir a conta
    requireRecentLogin(actor, now());
    const blocker = closeAccountBlocker(actor.roles);
    if (blocker) throw new AccountError(blocker);
    if (!confirmsEmail(input.confirmEmail, actor.email)) {
      throw new AccountError("Digite o e-mail da sua conta para confirmar.");
    }
    if (await deps.hasOpenOrders(actor.id)) {
      throw new AccountError(
        "Você tem pedidos em andamento. A conta pode ser excluída depois da entrega ou do cancelamento.",
      );
    }
    const email = anonymizedEmail(actor.id);
    const at = now();
    await deps.write(async (manager) => {
      await deps.repository.anonymize(manager, actor.id, {
        name: ANONYMIZED_NAME,
        email,
        at,
      });
      // Sem o e-mail antigo na auditoria: ela é imutável
      await deps.recordAuditLog(manager, {
        actorId: actor.id,
        action: "identity.conta_anonimizada",
        entityType: "user",
        entityId: actor.id,
        after: { anonymizedAt: at.toISOString() },
      });
      const payload: UsuarioAnonimizadoV1 = {
        userId: actor.id,
        anonymizedEmail: email,
      };
      await deps.events.publish(manager, [
        {
          type: USUARIO_ANONIMIZADO,
          version: 1,
          aggregateId: actor.id,
          payload,
        },
      ]);
    });
  };
}
