import { AreaHeader } from "../_components/area-header";
import { guardArea } from "../_lib/guard";

export default async function CreatorLayout({
  children,
}: LayoutProps<"/creatorzone">) {
  const user = await guardArea("creatorzone", "/creatorzone");
  return (
    <>
      <AreaHeader
        user={user}
        area="creatorzone"
        links={[
          { href: "/creatorzone", label: "Início" },
          { href: "/creatorzone/artes", label: "Minhas artes" },
          { href: "/creatorzone/vendas", label: "Vendas" },
          { href: "/creatorzone/perfil", label: "Perfil" },
          { href: "/creatorzone/cadastro", label: "Repasse e termo" },
        ]}
      />
      <main className="area-main">{children}</main>
    </>
  );
}
