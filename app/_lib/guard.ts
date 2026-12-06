import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  decideAccess,
  getCurrentUser,
  type Area,
  type CurrentUser,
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
