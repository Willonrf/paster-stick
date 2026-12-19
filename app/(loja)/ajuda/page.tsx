import type { Metadata } from "next";
import Link from "next/link";
import { formatLeadTime, getCatalogSettings } from "@/modules/catalog";
import { getInstallmentSettings, installmentsLabel } from "@/modules/payment";
import { JsonLd } from "../../_components/json-ld";
import { faqItems } from "../../_lib/faq";

export const metadata: Metadata = {
  title: "Como aplicar e cuidar do seu adesivo | Paster Stick",
  description:
    "Passo a passo para aplicar adesivos de vinil sem bolhas, cuidados para durar mais e respostas sobre prazo, pagamento, tamanhos e trocas.",
  alternates: { canonical: "/ajuda" },
};

export default async function HelpPage() {
  const [{ productionDays }, installments] = await Promise.all([
    getCatalogSettings(),
    getInstallmentSettings(),
  ]);
  const faq = faqItems(
    formatLeadTime(productionDays),
    installmentsLabel(installments),
  );
  return (
    <article className="stack-lg narrow">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faq.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }}
      />
      <header className="stack">
        <h1>Como aplicar e cuidar do seu adesivo</h1>
        <p className="lead">
          Alguns cuidados simples fazem o adesivo durar anos no notebook, na
          garrafa ou no caderno.
        </p>
      </header>

      <section className="stack" aria-labelledby="aplicar">
        <h2 id="aplicar">Passo a passo para aplicar</h2>
        <ol>
          <li>Limpe a superfície com pano seco (ou álcool) e deixe secar.</li>
          <li>
            Descole o papel de trás devagar, a partir de uma ponta, sem tocar na
            cola.
          </li>
          <li>
            Encoste o adesivo pelo centro e alise para as bordas com o dedo ou
            um cartão: assim o ar sai e não ficam bolhas.
          </li>
          <li>Pressione as bordas por alguns segundos.</li>
          <li>Espere 24 horas antes de molhar ou lavar.</li>
        </ol>
      </section>

      <section className="stack" aria-labelledby="cuidados">
        <h2 id="cuidados">Para durar mais</h2>
        <ul>
          <li>Lave à mão; a lava-louças e água muito quente soltam a cola.</li>
          <li>Evite esfregar com esponja abrasiva em cima da arte.</li>
          <li>Sol forte todo dia desbota qualquer impressão com o tempo.</li>
          <li>
            Superfícies ásperas, com pó ou recém-pintadas seguram menos o
            adesivo.
          </li>
        </ul>
      </section>

      <section className="stack" aria-labelledby="perguntas">
        <h2 id="perguntas">Perguntas frequentes</h2>
        {faq.map((item) => (
          <details key={item.question} className="card">
            <summary>{item.question}</summary>
            <p>{item.answer}</p>
          </details>
        ))}
        <p>
          Mais detalhes em{" "}
          <Link href="/politicas/trocas">Trocas e devoluções</Link>. Não achou a
          resposta? <Link href="/ajuda/contato">Fale com a gente</Link>.
        </p>
      </section>
    </article>
  );
}
