import { hasAnyRole, isStaff, type CurrentUser, type Role } from "./roles";

export type Area = "conta" | "creatorzone" | "adm";

export type AccessDenial = "login" | "forbidden" | "two-factor";
export type AccessDecision =
  { allowed: true } | { allowed: false; reason: AccessDenial };

const AREA_PREFIXES: [string, Area][] = [
  ["/clientzone/conta", "conta"],
  ["/creatorzone", "creatorzone"],
  ["/adm", "adm"],
];

const AREA_ROLES: Record<Area, readonly Role[] | null> = {
  conta: null, // qualquer usuário autenticado
  creatorzone: ["ARTISTA"], // o papel é concedido quando o artista é aprovado
  adm: ["ADMIN", "OPERADOR_PRODUCAO"],
};

export function areaFromPath(pathname: string): Area | null {
  const match = AREA_PREFIXES.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  return match ? match[1] : null;
}

export function decideAccess(
  area: Area,
  user: CurrentUser | null,
): AccessDecision {
  if (!user) return { allowed: false, reason: "login" };
  const roles = AREA_ROLES[area];
  if (roles && !hasAnyRole(user, roles)) {
    return { allowed: false, reason: "forbidden" };
  }
  if (area === "adm" && !user.twoFactorEnabled) {
    return { allowed: false, reason: "two-factor" };
  }
  return { allowed: true };
}

export class AccessDeniedError extends Error {
  constructor(readonly reason: AccessDenial) {
    super(`Acesso negado: ${reason}`);
    this.name = "AccessDeniedError";
  }
}

/** Checagem repetida nos casos de uso (defesa em profundidade além do proxy). */
export function authorize(
  user: CurrentUser | null,
  requirement: Area | readonly Role[],
): CurrentUser {
  if (!user) throw new AccessDeniedError("login");
  if (typeof requirement === "string") {
    const decision = decideAccess(requirement, user);
    if (!decision.allowed) throw new AccessDeniedError(decision.reason);
    return user;
  }
  if (!hasAnyRole(user, requirement)) throw new AccessDeniedError("forbidden");
  // Ação reservada à equipe: o usuário precisa ter 2FA ativo
  const staffOnly = requirement.every((role) => isStaff({ roles: [role] }));
  if (staffOnly && !user.twoFactorEnabled) {
    throw new AccessDeniedError("two-factor");
  }
  return user;
}

/** Ações sensíveis (reembolso, papéis, repasse, chave Pix) pedem login recente. */
export const RECENT_LOGIN_MINUTES = 15;
/** Sessão da equipe dura um turno, contado do login (a do cliente, 7 dias). */
export const STAFF_SESSION_HOURS = 12;

export class ReauthenticationRequiredError extends Error {
  constructor() {
    super("Confirme seu acesso: entre de novo para continuar.");
    this.name = "ReauthenticationRequiredError";
  }
}

/** Login feito há no máximo RECENT_LOGIN_MINUTES; sem a data, exige de novo. */
export function requireRecentLogin(user: CurrentUser, now = new Date()) {
  const at = user.authenticatedAt;
  if (!at || now.getTime() - at.getTime() > RECENT_LOGIN_MINUTES * 60_000) {
    throw new ReauthenticationRequiredError();
  }
}

/** Sessão da equipe aberta há mais de STAFF_SESSION_HOURS: vencida. */
export function staffSessionExpired(
  user: CurrentUser,
  sessionCreatedAt: Date,
  now = new Date(),
): boolean {
  return (
    isStaff(user) &&
    now.getTime() - sessionCreatedAt.getTime() > STAFF_SESSION_HOURS * 3_600_000
  );
}
