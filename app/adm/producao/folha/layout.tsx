import { guardRoles } from "../../../_lib/guard";

// Margens da folha: só ADMIN (a produção só lê, na prévia dos lotes)
export default async function SheetLayout({
  children,
}: LayoutProps<"/adm/producao/folha">) {
  await guardRoles("adm", ["ADMIN"], "/adm/producao/folha");
  return children;
}
