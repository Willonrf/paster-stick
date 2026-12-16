export const ROLES = [
  "CLIENTE",
  "ARTISTA",
  "ADMIN",
  "OPERADOR_PRODUCAO",
] as const;
export type Role = (typeof ROLES)[number];

/** Papéis da equipe interna: acessam o /adm, exigem 2FA e não entram por link mágico. */
export const STAFF_ROLES: readonly Role[] = ["ADMIN", "OPERADOR_PRODUCAO"];

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
  roles: Role[];
  twoFactorEnabled: boolean;
  /** E-mail confirmado pelo link (cadastro) ou pelo link mágico. */
  emailVerified?: boolean;
  /** Quando a sessão foi aberta (login); base da exigência de login recente. */
  authenticatedAt?: Date;
}

export const isRole = (value: unknown): value is Role =>
  ROLES.includes(value as Role);

/** Normaliza papéis vindos do banco: ignora valores desconhecidos e repetidos. */
export function parseRoles(value: unknown): Role[] {
  const list = typeof value === "string" ? safeJson(value) : value;
  return Array.isArray(list) ? [...new Set(list.filter(isRole))] : [];
}

export const hasAnyRole = (
  user: Pick<CurrentUser, "roles">,
  roles: readonly Role[],
) => user.roles.some((role) => roles.includes(role));

export const isStaff = (user: Pick<CurrentUser, "roles">) =>
  hasAnyRole(user, STAFF_ROLES);

function safeJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
