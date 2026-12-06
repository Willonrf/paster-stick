import Link from "next/link";
import type { CurrentUser } from "@/modules/identity";
import { signOutAction } from "../_lib/auth-actions";
import { NavLinks, type NavLink } from "./nav-links";

/** Cabeçalho das três visões, com a diferença visual de cada uma. */
export function AreaHeader({
  user,
  area,
  links = [],
  loginNext,
}: {
  user: CurrentUser | null;
  area: "clientzone" | "creatorzone" | "adm";
  links?: NavLink[];
  /** Para onde voltar depois do login, quando não há sessão. */
  loginNext?: string;
}) {
  const label = { clientzone: null, creatorzone: "Creator", adm: "Admin" }[
    area
  ];
  return (
    <header className={`area-header area-${area}`}>
      <div className="area-header-inner">
        <Link href="/" className="logo">
          Paster Stick
        </Link>
        {label && <span className="tag">{label}</span>}
        {links.length > 0 && <NavLinks links={links} />}
        <div className="area-account">
          {user ? (
            <>
              <span className="area-user">{user.name}</span>
              <form action={signOutAction}>
                <button className="btn btn-outline btn-sm">Sair</button>
              </form>
            </>
          ) : (
            <Link
              href={
                loginNext
                  ? `/entrar?proximo=${encodeURIComponent(loginNext)}`
                  : "/entrar"
              }
              className="btn btn-outline btn-sm"
            >
              Entrar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
