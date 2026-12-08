import { guardRoles } from "../../_lib/guard";

// Só ADMIN revisa artes (a equipe de produção não vê a curadoria)
export default async function Layout({
  children,
}: LayoutProps<"/adm/curadoria">) {
  await guardRoles("adm", ["ADMIN"], "/adm/curadoria");
  return children;
}
