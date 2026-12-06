import Link from "next/link";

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

export default function Home() {
  return (
    <>
      <header className="nav">
        <span className="logo">Paster Stick</span>
        <div className="nav-actions">
          <Link href="/clientzone">Ver a loja</Link>
          <Link href="/em-construcao" className="btn btn-outline">
            Conhecer
          </Link>
        </div>
      </header>

      <main>
        <section className="hero">
          <span className="badge">Para artistas</span>
          <h1>
            Na era da IA, o que é <em>humano</em> vale ainda mais.
          </h1>
          <p className="lead">
            Máquinas aprenderam a gerar imagens. Mas não aprenderam a sentir, a
            errar, a recomeçar. Sua arte é única porque <strong>você</strong> é
            único — e seus fãs querem levar um pedaço disso com eles.
          </p>
          <div className="actions">
            <Link href="/em-construcao" className="btn btn-cta">
              Criar meus adesivos
            </Link>
            <Link href="/em-construcao" className="btn btn-outline">
              Saiba mais
            </Link>
          </div>
        </section>

        <section className="grid">
          {pillars.map((p) => (
            <article key={p.title} className="card">
              <span className="tag">{p.tag}</span>
              <h2>{p.title}</h2>
              <p>{p.text}</p>
            </article>
          ))}
        </section>

        <section className="banner">
          <h2>Não deixe sua arte presa na tela.</h2>
          <p>Cole sua criatividade no mundo — um adesivo de cada vez.</p>
          <Link href="/em-construcao" className="btn btn-cta">
            Quero começar
          </Link>
        </section>
      </main>

      <footer className="footer">
        © {new Date().getFullYear()} Paster Stick · Feito por e para artistas.
      </footer>
    </>
  );
}
