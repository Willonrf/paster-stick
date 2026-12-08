import { headers } from "next/headers";
import { countCartItems } from "@/modules/cart";
import { getCurrentUser } from "@/modules/identity";
import { AreaHeader } from "../_components/area-header";
import type { NavLink } from "../_components/nav-links";
import { cartOwner } from "../_lib/cart";

export default async function StoreLayout({
  children,
}: LayoutProps<"/clientzone">) {
  const user = await getCurrentUser(await headers());
  const cartCount = await countCartItems(await cartOwner(user));
  const links: NavLink[] = [
    { href: "/clientzone", label: "Loja" },
    { href: "/clientzone/produtos", label: "Adesivos", prefix: true },
    { href: "/clientzone/artistas", label: "Artistas", prefix: true },
  ];
  links.push({
    href: "/clientzone/carrinho",
    label: cartCount ? `Carrinho (${cartCount})` : "Carrinho",
  });
  if (user) {
    links.push({
      href: "/clientzone/conta",
      label: "Minha conta",
      prefix: true,
    });
  }
  return (
    <>
      <AreaHeader
        user={user}
        area="clientzone"
        links={links}
        loginNext="/clientzone"
      />
      <main className="area-main">{children}</main>
      <footer className="footer">
        © {new Date().getFullYear()} Paster Stick · Arte humana, impressa com
        cuidado.
      </footer>
    </>
  );
}
