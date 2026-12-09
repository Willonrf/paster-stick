import type { Metadata } from "next";
import Link from "next/link";
import { isStaff } from "@/modules/identity";
import { ConfirmForm } from "../../../_components/confirm-form";
import { guardArea } from "../../../_lib/guard";
import { closeAccountAction } from "../../../_lib/privacy-actions";
import { ExportButton } from "./export-button";

export const metadata: Metadata = { title: "Privacidade | Paster Stick" };

export default async function PrivacyPage() {
  const user = await guardArea("conta", "/clientzone/conta/privacidade");
  const isTeam = isStaff(user);
  const isArtist = user.roles.includes("ARTISTA");

  return (
    <div className="stack narrow">
      <p>
        <Link href="/clientzone/conta">← Minha conta</Link>
      </p>
      <h1>Privacidade e seus dados</h1>
      <p className="muted">
        Você pode ver tudo o que guardamos sobre você e excluir a sua conta a
        qualquer momento (LGPD, art. 18). Saiba como tratamos os dados na{" "}
        <Link href="/clientzone/politicas/privacidade">
          política de privacidade
        </Link>
        .
      </p>

      <section className="card stack" aria-labelledby="exportar">
        <h2 id="exportar" className="h3">
          Baixar meus dados
        </h2>
        <p>
          Um arquivo JSON com a sua conta, os pedidos (itens, endereço de
          entrega e pagamentos){isArtist && ", o perfil de artista e as artes"}.
          Dados de cartão nunca passam por nós.
        </p>
        <ExportButton />
      </section>

      <section className="card stack" aria-labelledby="excluir">
        <h2 id="excluir" className="h3">
          Excluir minha conta
        </h2>
        {isTeam || isArtist ? (
          <p>
            {isTeam
              ? "Contas da equipe são encerradas pela administração."
              : "Contas de artista são encerradas pelo atendimento, depois do acerto dos repasses e da retirada dos produtos da loja."}
          </p>
        ) : (
          <>
            <p>
              Seu nome e e-mail são apagados, você sai da conta e não consegue
              mais entrar com ela. O carrinho é apagado. Os pedidos ficam
              guardados sem o seu e-mail, porque a lei exige (notas fiscais e
              Código de Defesa do Consumidor). Pedidos em andamento precisam
              terminar antes.
            </p>
            <ConfirmForm
              action={closeAccountAction}
              fields={{}}
              submitLabel="Excluir minha conta"
              confirmTitle="Excluir a conta?"
              confirmText={
                <p>
                  Isso não pode ser desfeito. Para comprar de novo, você vai
                  precisar criar outra conta.
                </p>
              }
            >
              <div className="field">
                <label htmlFor="email">Digite o e-mail da conta</label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="off"
                  required
                  aria-describedby="email-dica"
                />
                <p id="email-dica" className="field-hint">
                  {user.email}
                </p>
              </div>
            </ConfirmForm>
          </>
        )}
      </section>
    </div>
  );
}
