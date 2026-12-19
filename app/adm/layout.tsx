import { AreaHeader } from "../_components/area-header";
import { AreaShell } from "../_components/area-shell";
import type { NavLink } from "../_components/nav-links";
import { guardArea } from "../_lib/guard";

export default async function AdminLayout({ children }: LayoutProps<"/adm">) {
  const user = await guardArea("adm", "/adm");
  const links: NavLink[] = [
    { href: "/adm", label: "Painel" },
    { href: "/adm/pedidos", label: "Pedidos", prefix: true },
    { href: "/adm/producao", label: "Produção" },
    { href: "/adm/atendimento", label: "Atendimento", prefix: true },
  ];
  if (user.roles.includes("ADMIN")) {
    links.push(
      { href: "/adm/catalogo", label: "Catálogo", prefix: true },
      { href: "/adm/curadoria", label: "Curadoria", prefix: true },
      { href: "/adm/artistas", label: "Artistas", prefix: true },
      { href: "/adm/descontos", label: "Descontos" },
      { href: "/adm/frete", label: "Frete" },
      { href: "/adm/pagamentos", label: "Pagamentos" },
      { href: "/adm/auditoria", label: "Auditoria" },
      { href: "/adm/fila", label: "Fila" },
    );
  }
  return (
    <>
      <AreaHeader user={user} area="adm" />
      <AreaShell links={links}>{children}</AreaShell>
    </>
  );
}
