import { guardRoles } from "../../_lib/guard";

// Comissões e repasses: só ADMIN (a equipe de produção não vê)
export default async function Layout({
  children,
}: LayoutProps<"/adm/artistas">) {
  await guardRoles("adm", ["ADMIN"], "/adm/artistas");
  return children;
}
