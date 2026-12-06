import { headers } from "next/headers";
import { getCurrentUser } from "@/modules/identity";
import { AreaHeader } from "../_components/area-header";
import type { NavLink } from "../_components/nav-links";

export default async function StoreLayout({
  children,
}: LayoutProps<"/clientzone">) {
  const user = await getCurrentUser(await headers());
  const links: NavLink[] = [
    { href: "/clientzone", label: "Loja" },
    { href: "/clientzone/produtos", label: "Adesivos", prefix: true },
  ];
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
