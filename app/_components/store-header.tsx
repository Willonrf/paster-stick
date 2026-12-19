import Link from "next/link";
import { listStoreCategories } from "@/modules/catalog";
import { isStaff, type CurrentUser } from "@/modules/identity";
import { signOutAction } from "../_lib/auth-actions";
import { MATERIAL_PAGES } from "../_lib/material-pages";
import { Drawer } from "./drawer";
import { MenuIcon, SearchIcon, UserIcon } from "./icons";
import { LoginLink } from "./login-link";
import { NavLinks } from "./nav-links";

/**
 * Cabeçalho da loja: menu (gaveta à esquerda no celular), logo, busca,
 * conta e carrinho como ícones que abrem painéis laterais, e a barra de
 * categorias no desktop.
 */
export async function StoreHeader({
  user,
  cartDrawer,
}: {
  user: CurrentUser | null;
  /** Gatilho e painel do carrinho (ilha do cliente). */
  cartDrawer: React.ReactNode;
}) {
  const categories = await listStoreCategories();
  return (
    <header className="area-header area-loja store-header">
      <div className="store-header-inner">
        <Drawer
          title="Menu"
          side="left"
          trigger={<MenuIcon />}
          triggerLabel="Abrir o menu"
          triggerClassName="icon-button store-menu-button"
          fallbackHref="/adesivos"
        >
          <nav aria-label="Menu" className="drawer-nav">
            <Link href="/">Início</Link>
            <Link href="/adesivos">Todos os adesivos</Link>
            {categories.length > 0 && (
              <>
                <p className="drawer-nav-title">Categorias</p>
                {categories.map((c) => (
                  <Link key={c.id} href={`/categorias/${c.slug}`}>
                    {c.name}
                  </Link>
                ))}
              </>
            )}
            <p className="drawer-nav-title">Materiais</p>
            {Object.entries(MATERIAL_PAGES).map(([slug, page]) => (
              <Link key={slug} href={`/materiais/${slug}`}>
                {page.name}
              </Link>
            ))}
            <p className="drawer-nav-title">Paster Stick</p>
            <Link href="/artistas">Artistas Parceiros</Link>
            <Link href="/manifesto">Manifesto</Link>
            <Link href="/ajuda">Ajuda e perguntas frequentes</Link>
          </nav>
        </Drawer>

        <Link href="/" className="logo">
          Paster Stick
        </Link>

        <form action="/adesivos" role="search" className="store-search">
          <label htmlFor="busca-topo" className="visually-hidden">
            Buscar adesivos
          </label>
          <input
            id="busca-topo"
            name="busca"
            type="search"
            placeholder="Buscar adesivos"
          />
          <button className="icon-button" aria-label="Buscar">
            <SearchIcon />
          </button>
        </form>

        <div className="store-actions">
          <Drawer
            title={user ? "Minha conta" : "Entrar"}
            trigger={<UserIcon />}
            triggerLabel={user ? "Minha conta" : "Entrar ou criar conta"}
            triggerClassName="icon-button"
            fallbackHref={user ? "/conta" : "/entrar"}
          >
            {user ? (
              <div className="stack">
                <p>
                  Olá, <strong>{user.name}</strong>
                </p>
                <nav aria-label="Conta" className="drawer-nav">
                  <Link href="/conta/pedidos">Meus pedidos</Link>
                  <Link href="/conta">Minha conta</Link>
                  <Link href="/conta/dados">Meus dados</Link>
                  <Link href="/conta/enderecos">Endereços</Link>
                  <Link href="/conta/seguranca">Segurança</Link>
                  <Link href="/conta/privacidade">Privacidade e dados</Link>
                  {user.roles.includes("ARTISTA") && (
                    <Link href="/creatorzone">Área do artista</Link>
                  )}
                  {isStaff(user) && <Link href="/adm">Administração</Link>}
                </nav>
                <form action={signOutAction}>
                  <button className="btn btn-outline btn-sm">Sair</button>
                </form>
              </div>
            ) : (
              <div className="stack">
                <p>Entre para acompanhar seus pedidos.</p>
                <LoginLink className="btn btn-outline" />
                <p>
                  Primeira vez? <Link href="/cadastro">Criar conta</Link>. A
                  conta também pode ser criada na hora de finalizar a compra.
                </p>
              </div>
            )}
          </Drawer>
          {cartDrawer}
        </div>
      </div>
      <div className="category-bar">
        <NavLinks
          label="Principal"
          links={[
            { href: "/", label: "Loja" },
            { href: "/adesivos", label: "Adesivos", prefix: true },
            ...categories.map((c) => ({
              href: `/categorias/${c.slug}`,
              label: c.name,
            })),
            { href: "/artistas", label: "Artistas", prefix: true },
          ]}
        />
      </div>
    </header>
  );
}
