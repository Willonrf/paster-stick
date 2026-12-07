import { guardRoles } from "../../_lib/guard";

// Descontos e cupons: só ADMIN
export default async function DiscountsLayout({
  children,
}: LayoutProps<"/adm/descontos">) {
  await guardRoles("adm", ["ADMIN"], "/adm/descontos");
  return children;
}
