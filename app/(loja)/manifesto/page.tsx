import type { Metadata } from "next";
import Link from "next/link";
import { getCompany } from "../../_lib/company";

export const metadata: Metadata = {
  title: "Manifesto | Paster Stick",
  description:
    "Na era da IA, o que é humano vale ainda mais. Conheça a Paster Stick e venda adesivos da sua arte, impressos em alta qualidade.",
  alternates: { canonical: "/manifesto" },
};

const pillars = [
  {
    tag: "Autenticidade",
    title: "Algoritmos imitam. Você cria.",
    text: "Uma IA gera mil imagens por minuto, mas nenhuma carrega a sua história, os seus erros bonitos e a sua intenção. É isso que seus fãs procuram.",
  },
  {
    tag: "Produto",
    title: "Sua arte, nas mãos de quem ama.",
    text: "Transforme suas ilustrações em adesivos com impressão de alta fidelidade: cores vivas, traços nítidos e acabamento que faz jus ao seu trabalho.",
  },
  {
    tag: "Independência",
    title: "Seu público, sua renda.",
    text: "Crie seus próprios produtos e venda direto para quem acompanha você. Sem intermediários decidindo o valor da sua arte.",
  },
];

export default async function ManifestoPage() {
  const company = await getCompany();
  return (
    <>
      <section className="hero">
        <span className="badge">Manifesto</span>
        <h1>
          Na era da IA, o que é <em>humano</em> vale ainda mais.
        </h1>
        <p className="lead">
          Máquinas aprenderam a gerar imagens. Mas não aprenderam a sentir, a
          errar, a recomeçar. Sua arte é única porque <strong>você</strong> é
          único — e seus fãs querem levar um pedaço disso com eles.
        </p>
        <div className="actions">
          <Link href="/adesivos" className="btn btn-outline">
            Ver os adesivos
          </Link>
        </div>
      </section>

      <section className="grid" aria-label="O que defendemos">
        {pillars.map((p) => (
          <article key={p.title} className="card">
            <span className="tag">{p.tag}</span>
            <h2>{p.title}</h2>
            <p>{p.text}</p>
          </article>
        ))}
      </section>

      <section className="banner" aria-labelledby="para-artistas">
        <h2 id="para-artistas">Não deixe sua arte presa na tela.</h2>
        <p>
          Crie sua conta e fale com a equipe: a gente analisa o seu portfólio,
          libera a área de artistas e você envia as artes para a curadoria.
          {company && (
            <>
              {" "}
              Contato:{" "}
              <a href={`mailto:${company.email}`} className="banner-link">
                {company.email}
              </a>
              .
            </>
          )}
        </p>
        <Link href="/cadastro" className="btn btn-cta">
          Quero vender minha arte
        </Link>
      </section>
    </>
  );
}
