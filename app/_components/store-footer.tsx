import Link from "next/link";
import { getCompany } from "../_lib/company";
import { MATERIAL_PAGES } from "../_lib/material-pages";

/** Rodapé da loja: políticas e identificação da empresa (CDC e Decreto 7.962/2013). */
export async function StoreFooter() {
  const company = await getCompany();
  return (
    <footer className="footer stack">
      <nav aria-label="Materiais" className="footer-links">
        {Object.entries(MATERIAL_PAGES).map(([slug, page]) => (
          <Link key={slug} href={`/materiais/${slug}`}>
            {page.heading}
          </Link>
        ))}
      </nav>
      <nav aria-label="Institucional" className="footer-links">
        <Link href="/manifesto">Manifesto</Link>
        <Link href="/ajuda">Ajuda e perguntas frequentes</Link>
        <Link href="/ajuda/contato">Fale com a gente</Link>
        <Link href="/politicas/termos">Termos de uso</Link>
        <Link href="/politicas/trocas">Trocas e devoluções</Link>
        <Link href="/politicas/privacidade">Privacidade</Link>
        <Link href="/politicas/cookies">Cookies</Link>
      </nav>
      {company && (
        <p className="footer-company">
          {company.name} · CNPJ {company.cnpj}
          <br />
          {company.address} ·{" "}
          <a href={`mailto:${company.email}`}>{company.email}</a>
        </p>
      )}
      <p>
        © {new Date().getFullYear()} Paster Stick · Arte humana, impressa com
        cuidado.
      </p>
    </footer>
  );
}
