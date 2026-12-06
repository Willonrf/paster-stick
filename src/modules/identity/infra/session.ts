import { parseRoles, type CurrentUser } from "../domain/roles";
import type { Auth } from "./auth";

export async function sessionUser(
  auth: Auth,
  headers: Headers,
): Promise<CurrentUser | null> {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  const { user } = session;
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    roles: parseRoles(user.roles),
    twoFactorEnabled: user.twoFactorEnabled === true,
  };
}
