import { guardRoles } from "../../_lib/guard";

// Pagamentos: só ADMIN
export default async function PaymentsLayout({
  children,
}: LayoutProps<"/adm/pagamentos">) {
  await guardRoles("adm", ["ADMIN"], "/adm/pagamentos");
  return children;
}
