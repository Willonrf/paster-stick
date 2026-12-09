import type { EntityManager } from "typeorm";
import type { Role } from "../domain/roles";

export interface UserRolesRepository {
  findRoles(manager: EntityManager, userId: string): Promise<Role[] | null>;
  findIdByEmail(manager: EntityManager, email: string): Promise<string | null>;
  /** Data de cadastro (users.created_at), ou null se o usuário não existe. */
  findCreatedAt(manager: EntityManager, userId: string): Promise<Date | null>;
  /** Nome e e-mail por id (ids inexistentes ficam de fora). */
  findNames(
    manager: EntityManager,
    userIds: string[],
  ): Promise<Map<string, { name: string; email: string }>>;
  /** Contas com o papel (ex.: ADMIN para avisos da equipe). */
  findByRole(
    manager: EntityManager,
    role: Role,
  ): Promise<{ id: string; name: string; email: string }[]>;
  setRoles(
    manager: EntityManager,
    userId: string,
    roles: Role[],
  ): Promise<void>;
}

/** Porta para a auditoria (implementada pela API pública do módulo audit). */
export type RecordAuditLog = (
  manager: EntityManager,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    ip?: string | null;
  },
) => Promise<void>;
