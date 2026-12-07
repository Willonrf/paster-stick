import { guardRoles } from "../../_lib/guard";

// Frete: só ADMIN
export default async function ShippingLayout({
  children,
}: LayoutProps<"/adm/frete">) {
  await guardRoles("adm", ["ADMIN"], "/adm/frete");
  return children;
}
