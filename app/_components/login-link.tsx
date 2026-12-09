"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** "Entrar" que volta para a página atual depois do login. */
export function LoginLink({ className }: { className?: string }) {
  const pathname = usePathname();
  const href =
    pathname && pathname !== "/entrar"
      ? `/entrar?proximo=${encodeURIComponent(pathname)}`
      : "/entrar";
  return (
    <Link href={href} className={className}>
      Entrar
    </Link>
  );
}
