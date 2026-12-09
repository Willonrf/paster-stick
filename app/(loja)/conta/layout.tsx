import { NavLinks } from "../../_components/nav-links";
import { guardArea } from "../../_lib/guard";

// O cabeçalho vem do layout da loja, app/(loja); aqui a exigência de sessão
// e o menu da conta (lateral no desktop, lista no topo no celular).
export default async function AccountLayout({
  children,
}: LayoutProps<"/conta">) {
  await guardArea("conta", "/conta");
  return (
    <div className="account-layout">
      <aside className="account-nav card">
        <NavLinks
          label="Seções da conta"
          links={[
            { href: "/conta", label: "Resumo" },
            { href: "/conta/pedidos", label: "Meus pedidos", prefix: true },
            { href: "/conta/seguranca", label: "Segurança" },
            { href: "/conta/privacidade", label: "Privacidade e dados" },
          ]}
        />
      </aside>
      <div className="stack">{children}</div>
    </div>
  );
}
