"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavLink {
  href: string;
  label: string;
  /** Marca como atual também nas subpáginas (ex.: /adm/catalogo/novo). */
  prefix?: boolean;
}

export function NavLinks({
  links,
  label = "Principal",
}: {
  links: NavLink[];
  label?: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="area-nav">
      {links.map((link) => {
        const current =
          pathname === link.href ||
          (link.prefix && pathname.startsWith(`${link.href}/`));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={current ? "page" : undefined}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
