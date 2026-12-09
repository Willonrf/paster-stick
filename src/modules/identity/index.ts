import { toNextJsHandler } from "better-auth/next-js";
import { recordAuditLog } from "@/modules/audit";
import { getDataSource } from "@/shared/db/data-source";
import {
  makeAssignRoles,
  type AssignRolesInput,
} from "./application/assign-roles";
import type { Role } from "./domain/roles";
import { authActions } from "./infra/auth-actions";
import { getAuth } from "./infra/instance";
import { sessionUser } from "./infra/session";
import { sqlUserRolesRepository } from "./infra/user-roles.repository";

export {
  AccessDeniedError,
  areaFromPath,
  authorize,
  decideAccess,
  type AccessDecision,
  type AccessDenial,
  type Area,
} from "./domain/access";
export { ROLES, isStaff, type CurrentUser, type Role } from "./domain/roles";
export { InvalidRolesError } from "./application/assign-roles";
export { USUARIO_CADASTRADO, type UsuarioCadastradoV1 } from "./events";
export type { ActionResult } from "./infra/auth-actions";

/** Usuário da sessão atual (cookie em `headers`), ou null. */
export const getCurrentUser = (headers: Headers) =>
  sessionUser(getAuth(), headers);

/** Data de cadastro do usuário (antifraude do pagamento), ou null. */
export const getUserRegisteredAt = async (userId: string) =>
  sqlUserRolesRepository.findCreatedAt((await getDataSource()).manager, userId);

/** Nome e e-mail dos usuários (autores na auditoria do /adm). */
export const getUserNames = async (userIds: string[]) =>
  sqlUserRolesRepository.findNames((await getDataSource()).manager, userIds);

/** Contas com o papel, para avisos à equipe (ex.: arte enviada à curadoria). */
export const listUsersWithRole = async (role: Role) =>
  sqlUserRolesRepository.findByRole((await getDataSource()).manager, role);

/** Handlers GET/POST de /api/auth/[...all]. */
export const authRouteHandlers = {
  GET: (request: Request) => toNextJsHandler(getAuth()).GET(request),
  POST: (request: Request) => toNextJsHandler(getAuth()).POST(request),
};

/** Ações de autenticação para Server Actions (cadastro, login, 2FA, saída). */
export const auth = () => authActions(getAuth());

const assignRolesUseCase = makeAssignRoles({
  repository: sqlUserRolesRepository,
  // Embrulhada: audit e identity se importam (ciclo na carga dos módulos)
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
});

/** Altera os papéis de um usuário (exige ADMIN com 2FA) e grava a auditoria. */
export async function assignRoles(input: AssignRolesInput) {
  const dataSource = await getDataSource();
  await dataSource.transaction((manager) => assignRolesUseCase(manager, input));
}

/** Concede papéis pelo sistema (bootstrap do primeiro admin), com auditoria sem autor. */
export async function grantRolesByEmail(email: string, add: Role[]) {
  const dataSource = await getDataSource();
  await dataSource.transaction(async (manager) => {
    const userId = await sqlUserRolesRepository.findIdByEmail(manager, email);
    if (!userId) throw new Error(`Usuário não encontrado: ${email}`);
    const current =
      (await sqlUserRolesRepository.findRoles(manager, userId)) ?? [];
    await assignRolesUseCase(manager, {
      actor: null,
      userId,
      roles: [...current, ...add],
    });
  });
}
