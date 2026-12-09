import { guardRoles } from "../../_lib/guard";
import { NavLinks } from "../../_components/nav-links";

// Catálogo: só ADMIN (o operador de produção também entra no /adm, mas não aqui)
export default async function CatalogLayout({
  children,
}: LayoutProps<"/adm/catalogo">) {
  await guardRoles("adm", ["ADMIN"], "/adm/catalogo");
  return (
    <div className="stack">
      <div className="subnav">
        <NavLinks
          label="Catálogo"
          links={[
            { href: "/adm/catalogo", label: "Produtos" },
            {
              href: "/adm/catalogo/categorias",
              label: "Categorias",
              prefix: true,
            },
            { href: "/adm/catalogo/configuracoes", label: "Configurações" },
          ]}
        />
      </div>
      {children}
    </div>
  );
}
