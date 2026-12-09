import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PIX_KEY_TYPE_LABELS, getMyArtistProfile } from "@/modules/creator";
import { formatPercent } from "@/shared/money";
import { guardArea } from "../_lib/guard";

export const metadata: Metadata = { title: "Creatorzone | Paster Stick" };

export default async function CreatorHome() {
  const user = await guardArea("creatorzone", "/creatorzone");
  const artist = await getMyArtistProfile(user);

  if (!artist) {
    return (
      <div className="stack narrow">
        <h1>Boas-vindas à Creatorzone</h1>
        <p className="lead">
          Na era da IA, o que é humano vale ainda mais. Aqui a sua arte vira
          adesivo e você recebe por cada venda.
        </p>
        <section className="card stack" aria-labelledby="next">
          <h2 id="next" className="h3">
            Primeiro passo: seu cadastro
          </h2>
          <p>
            Escolha o nome artístico, informe CPF ou CNPJ e a chave Pix para
            receber os repasses e aceite o termo de parceria. Leva um minuto.
          </p>
          <p>
            <Link href="/creatorzone/cadastro" className="btn btn-primary">
              Fazer meu cadastro
            </Link>
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="stack">
      <div className="artist-hello">
        {artist.avatarUrl ? (
          <Image
            src={artist.avatarUrl}
            alt=""
            width={72}
            height={72}
            unoptimized
            className="artist-avatar"
          />
        ) : (
          <span className="artist-avatar" aria-hidden="true">
            {artist.displayName[0]}
          </span>
        )}
        <div>
          <h1>Olá, {artist.displayName}</h1>
          <p className="product-meta">Artista parceiro(a) da Paster Stick</p>
        </div>
      </div>
      {!artist.termsCurrent && (
        <p className="alert" role="status">
          O termo de parceria mudou.{" "}
          <Link href="/creatorzone/cadastro">Leia e aceite a nova versão</Link>{" "}
          para continuar enviando artes.
        </p>
      )}
      <div className="creator-grid">
        <section className="card stack" aria-labelledby="artworks-title">
          <h2 id="artworks-title" className="h3">
            Minhas artes
          </h2>
          <p>
            Envie artes para a curadoria e acompanhe cada etapa, com os
            comentários da equipe.
          </p>
          <p>
            <Link href="/creatorzone/artes">Ver minhas artes</Link>
          </p>
        </section>
        <section className="card stack" aria-labelledby="profile-title">
          <h2 id="profile-title" className="h3">
            Perfil público
          </h2>
          <p>
            {artist.bio ??
              "Conte quem você é e como cria: a bio aparece na sua página na loja."}
          </p>
          <p className="product-meta">
            Endereço da sua página: /clientzone/artistas/{artist.slug}
          </p>
          <p>
            <Link href="/creatorzone/perfil">Editar perfil</Link>
          </p>
        </section>
        <section className="card stack" aria-labelledby="payout-title">
          <h2 id="payout-title" className="h3">
            Comissão e repasse
          </h2>
          <p>
            <strong>{formatPercent(artist.commissionBps)}</strong> do valor de
            cada adesivo vendido com a sua arte, depois dos descontos.
          </p>
          <dl className="details-list">
            <dt>{artist.documentKind}</dt>
            <dd>{artist.maskedDocument}</dd>
            <dt>Pix ({PIX_KEY_TYPE_LABELS[artist.pixKeyType]})</dt>
            <dd>{artist.maskedPixKey}</dd>
          </dl>
          <p>
            <Link href="/creatorzone/vendas">Ver vendas e repasses</Link>
            {" · "}
            <Link href="/creatorzone/cadastro">Trocar dados de repasse</Link>
          </p>
        </section>
      </div>
    </div>
  );
}
