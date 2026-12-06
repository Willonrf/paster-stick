import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  AccessDeniedError,
  authorize,
  decideAccess,
  getCurrentUser,
  type Area,
  type CurrentUser,
  type Role,
} from "@/modules/identity";
import { deniedDestination } from "./access";

/** Checagem na renderização (além do proxy). Redireciona quem não pode entrar. */
export async function guardArea(
  area: Area,
  path: string,
): Promise<CurrentUser> {
  const user = await getCurrentUser(await headers());
  const decision = decideAccess(area, user);
  if (!decision.allowed) redirect(deniedDestination(decision.reason, path));
  return user!;
}

/** Área + papel específico (ex.: catálogo só para ADMIN dentro do /adm). */
export async function guardRoles(
  area: Area,
  roles: readonly Role[],
  path: string,
): Promise<CurrentUser> {
  const user = await guardArea(area, path);
  try {
    return authorize(user, roles);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      redirect(deniedDestination(error.reason, path));
    }
    throw error;
  }
}
