import type { EntityManager } from "typeorm";
import { authorize, requireRecentLogin } from "../domain/access";
import { isRole, type CurrentUser, type Role } from "../domain/roles";
import type { RecordAuditLog, UserRolesRepository } from "./ports";

export interface AssignRolesInput {
  /** Quem executa: um ADMIN com 2FA, ou null quando é o sistema (ex.: script de bootstrap). */
  actor: CurrentUser | null;
  userId: string;
  roles: readonly string[];
  ip?: string | null;
}

export class InvalidRolesError extends Error {
  name = "InvalidRolesError";
}

export function makeAssignRoles(deps: {
  repository: UserRolesRepository;
  recordAuditLog: RecordAuditLog;
}) {
  return async (manager: EntityManager, input: AssignRolesInput) => {
    if (input.actor) {
      authorize(input.actor, ["ADMIN"]);
      requireRecentLogin(input.actor);
    }

    const roles = [...new Set(input.roles)];
    if (roles.length === 0 || !roles.every(isRole)) {
      throw new InvalidRolesError(
        `Papéis inválidos: ${input.roles.join(", ")}`,
      );
    }
    if (input.actor?.id === input.userId && !roles.includes("ADMIN")) {
      throw new InvalidRolesError(
        "Um admin não pode remover o próprio acesso de ADMIN",
      );
    }

    const current = await deps.repository.findRoles(manager, input.userId);
    if (!current) throw new InvalidRolesError("Usuário não encontrado");

    await deps.repository.setRoles(manager, input.userId, roles as Role[]);
    await deps.recordAuditLog(manager, {
      actorId: input.actor?.id ?? null,
      action: "identity.papeis_alterados",
      entityType: "user",
      entityId: input.userId,
      before: { roles: current },
      after: { roles },
      ip: input.ip ?? null,
    });
  };
}
