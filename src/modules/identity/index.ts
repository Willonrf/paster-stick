import { toNextJsHandler } from "better-auth/next-js";
import { recordAuditLog } from "@/modules/audit";
import { hasOpenOrders } from "@/modules/ordering";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus } from "@/shared/events";
import {
  makeAssignRoles,
  type AssignRolesInput,
} from "./application/assign-roles";
import type { Role } from "./domain/roles";
import { makeCloseAccount } from "./application/close-account";
import { authorize, requireRecentLogin } from "./domain/access";
import type { CurrentUser } from "./domain/roles";
import { sqlAccountRepository } from "./infra/account.repository";
import { authActions, type ActionResult } from "./infra/auth-actions";
import { sqlDevices } from "./infra/devices";
import { getAuth } from "./infra/instance";
import { sessionUser } from "./infra/session";
import { purgeExpiredAuthData as purgeAuth } from "./infra/retention";
import { sendAuthorizedPasswordReset } from "./infra/authorized-reset";
import { resetTwoFactor } from "./infra/two-factor-reset";
import { sqlUserRolesRepository } from "./infra/user-roles.repository";

export {
  AccessDeniedError,
  RECENT_LOGIN_MINUTES,
  ReauthenticationRequiredError,
  STAFF_SESSION_HOURS,
  areaFromPath,
  authorize,
  decideAccess,
  requireRecentLogin,
  type AccessDecision,
  type AccessDenial,
  type Area,
} from "./domain/access";
export { ROLES, isStaff, type CurrentUser, type Role } from "./domain/roles";
export { InvalidRolesError } from "./application/assign-roles";
export {
  USUARIO_2FA_DESLIGADO,
  USUARIO_ANONIMIZADO,
  USUARIO_CADASTRADO,
  USUARIO_EMAIL_ALTERADO,
  USUARIO_SENHA_ALTERADA,
  type Usuario2faDesligadoV1,
  type UsuarioAnonimizadoV1,
  type UsuarioCadastradoV1,
  type UsuarioEmailAlteradoV1,
  type UsuarioSenhaAlteradaV1,
} from "./events";
export { ANONYMIZED_NAME, AccountError } from "./domain/account";
export type { ActionResult } from "./infra/auth-actions";
export type { Device } from "./infra/devices";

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

/**
 * Troca do e-mail (/conta/dados, L2): exige login recente (o e-mail recupera
 * a senha da conta) e manda o link de confirmação para o endereço novo.
 */
export async function requestEmailChange(
  actor: CurrentUser,
  headers: Headers,
  newEmail: string,
): Promise<ActionResult> {
  authorize(actor, "conta");
  requireRecentLogin(actor);
  if (newEmail.toLowerCase() === actor.email.toLowerCase()) {
    return { ok: false, error: "Este já é o e-mail da conta." };
  }
  return authActions(getAuth()).changeEmail(headers, newEmail);
}

// ---------- Aparelhos conectados (/conta/seguranca, AS4) ----------

/** Dono e sessão desta requisição; null sem login. */
async function currentSession(headers: Headers) {
  const session = await getAuth().api.getSession({ headers });
  return session
    ? { userId: session.user.id, sessionId: session.session.id }
    : null;
}

/** Acessos abertos da própria conta, o atual primeiro; null sem login. */
export async function listMyDevices(headers: Headers) {
  const current = await currentSession(headers);
  if (!current) return null;
  return sqlDevices.list(
    (await getDataSource()).manager,
    current.userId,
    current.sessionId,
  );
}

/** Encerra outro acesso da própria conta; false se não é dela ou já saiu. */
export async function signOutMyDevice(headers: Headers, sessionId: string) {
  const current = await currentSession(headers);
  if (!current) return false;
  return sqlDevices.signOut(
    (await getDataSource()).manager,
    current.userId,
    current.sessionId,
    sessionId,
  );
}

/** "Sair dos outros aparelhos": devolve quantos acessos foram encerrados. */
export async function signOutMyOtherDevices(headers: Headers) {
  const current = await currentSession(headers);
  if (!current) return 0;
  return sqlDevices.signOutOthers(
    (await getDataSource()).manager,
    current.userId,
    current.sessionId,
  );
}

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

/**
 * Tira o 2FA de quem perdeu o autenticador e os códigos (npm run
 * identity:reset-2fa), autorizado por outro ADMIN com 2FA e auditado. Com
 * `passwordLink` (perdeu também a senha, AS6), manda o link de senha nova
 * depois de gravar a redefinição.
 */
export async function resetTwoFactorByEmail(input: {
  email: string;
  adminEmail: string;
  reason: string;
  passwordLink?: boolean;
}) {
  const dataSource = await getDataSource();
  const result = await dataSource.transaction((manager) =>
    resetTwoFactor(manager, (m, entry) => recordAuditLog(m, entry), input),
  );
  if (input.passwordLink) {
    await sendAuthorizedPasswordReset(getAuth(), result.user);
  }
  return { sessionsRevoked: result.sessionsRevoked };
}

// ---------- LGPD (/conta/privacidade) ----------

/** Dados da própria conta, para a exportação (sem senha nem segredo do 2FA). */
export async function getMyAccountData(actor: CurrentUser) {
  authorize(actor, "conta");
  return sqlAccountRepository.find((await getDataSource()).manager, actor.id);
}

const closeAccountUseCase = makeCloseAccount({
  repository: sqlAccountRepository,
  // Embrulhada: ordering importa identity (ciclo na carga dos módulos)
  hasOpenOrders: (userId) => hasOpenOrders(userId),
  events: outboxEventBus,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  write: async (run) => (await getDataSource()).transaction(run),
});

/**
 * A pessoa exclui a própria conta: anonimiza nome e e-mail, apaga login, 2FA
 * e sessões (sai na hora) e publica `usuario.anonimizado`. Só clientes, sem
 * pedido em andamento, confirmando com o e-mail da conta.
 */
export const closeMyAccount = (
  actor: CurrentUser,
  input: { confirmEmail: string },
) => closeAccountUseCase(actor, input);

/** Job do worker: sessões e links vencidos, falhas de login antigas. */
export const purgeExpiredAuthData = async () =>
  purgeAuth((await getDataSource()).manager);
