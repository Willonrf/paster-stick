import { AreaHeader } from "../_components/area-header";
import type { NavLink } from "../_components/nav-links";
import { guardArea } from "../_lib/guard";

export default async function AdminLayout({ children }: LayoutProps<"/adm">) {
  const user = await guardArea("adm", "/adm");
  const links: NavLink[] = [{ href: "/adm", label: "Painel" }];
  if (user.roles.includes("ADMIN")) {
    links.push({ href: "/adm/catalogo", label: "Catálogo", prefix: true });
  }
  return (
    <>
      <AreaHeader user={user} area="adm" links={links} />
      <main className="area-main">{children}</main>
    </>
  );
}
