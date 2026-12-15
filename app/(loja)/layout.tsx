import { headers } from "next/headers";
import { countCartItems } from "@/modules/cart";
import { getCurrentUser } from "@/modules/identity";
import { AreaHeader } from "../_components/area-header";
import type { NavLink } from "../_components/nav-links";
import { StoreFooter } from "../_components/store-footer";
import { cartOwner } from "../_lib/cart";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser(await headers());
  const cartCount = await countCartItems(await cartOwner(user));
  const links: NavLink[] = [
    { href: "/", label: "Loja" },
    { href: "/adesivos", label: "Adesivos", prefix: true },
    { href: "/artistas", label: "Artistas", prefix: true },
  ];
  links.push({
    href: "/carrinho",
    label: cartCount ? `Carrinho (${cartCount})` : "Carrinho",
  });
  if (user) {
    links.push({
      href: "/conta",
      label: "Minha conta",
      prefix: true,
    });
  }
  return (
    <>
      <AreaHeader user={user} area="loja" links={links} loginNext="/" />
      <main className="area-main">{children}</main>
      <StoreFooter />
    </>
  );
}
