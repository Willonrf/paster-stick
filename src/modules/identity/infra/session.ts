import { staffSessionExpired } from "../domain/access";
import { parseRoles, type CurrentUser } from "../domain/roles";
import type { Auth } from "./auth";

export async function sessionUser(
  auth: Auth,
  headers: Headers,
  now = new Date(),
): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const { user } = session;
  const current: CurrentUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    roles: parseRoles(user.roles),
    twoFactorEnabled: user.twoFactorEnabled === true,
    emailVerified: user.emailVerified === true,
    authenticatedAt: session.session.createdAt,
  };
  // Equipe: a sessão vence um turno depois do login, mesmo em uso
  if (staffSessionExpired(current, session.session.createdAt, now)) {
    await auth.api.revokeSession({
      headers,
      body: { token: session.session.token },
    });
    return null;
  }
  return current;
}
