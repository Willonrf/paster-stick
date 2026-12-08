import { guardRoles } from "../../_lib/guard";

// Só ADMIN (a equipe de produção não vê auditoria nem a fila)
export default async function Layout({
  children,
}: LayoutProps<"/adm/auditoria">) {
  await guardRoles("adm", ["ADMIN"], "/adm/auditoria");
  return children;
}
