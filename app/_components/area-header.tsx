import Link from "next/link";
import type { CurrentUser } from "@/modules/identity";
import { signOutAction } from "../_lib/auth-actions";

/** Cabeçalho das áreas logadas, com a diferença visual de cada visão. */
export function AreaHeader({
  user,
  area,
}: {
  user: CurrentUser;
  area: "clientzone" | "creatorzone" | "adm";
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
        <span className="area-user">{user.name}</span>
        <form action={signOutAction}>
          <button className="btn btn-outline btn-sm">Sair</button>
        </form>
      </div>
    </header>
  );
}
