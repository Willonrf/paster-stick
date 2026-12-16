import type { ReactNode } from "react";
import { NavLinks, type NavLink } from "./nav-links";

/**
 * Corpo do /adm e da /creatorzone: seções numa barra lateral fixa no
 * desktop e numa faixa rolável no celular (um toque, sem abrir menu).
 */
export function AreaShell({
  links,
  children,
}: {
  links: NavLink[];
  children: ReactNode;
}) {
  return (
    <div className="area-shell">
      <aside className="area-sidebar">
        <NavLinks links={links} label="Seções" />
      </aside>
      <main id="conteudo" tabIndex={-1} className="area-main">
        {children}
      </main>
    </div>
  );
}
