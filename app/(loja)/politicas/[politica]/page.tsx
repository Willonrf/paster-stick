import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getCompany, type Company } from "../../../_lib/company";

/** Atualize a data a cada mudança de texto. */
const UPDATED_AT = "19/12/2026";

const contact = (company: Company | null) =>
  company ? (
    <a href={`mailto:${company.email}`}>{company.email}</a>
  ) : (
    "o e-mail de atendimento indicado no rodapé"
  );

const POLICIES: Record<
  string,
  { title: string; body: (company: Company | null) => ReactNode }
> = {
  trocas: {
    title: "Trocas, devoluções e cancelamento",
    body: (company) => (
      <>
        <p>
          Cada adesivo é impresso sob demanda depois da confirmação do pagamento
          e da nota fiscal. Por isso o cancelamento e a devolução seguem estas
          regras:
        </p>
        <h2 className="h3">Cancelamento antes da impressão</h2>
        <p>
          Enquanto nenhum item do pedido entrou em impressão, você cancela
          sozinho na página do pedido, em{" "}
          <Link href="/conta/pedidos">Meus pedidos</Link>. Se o pedido já foi
          pago, o valor volta pelo mesmo meio de pagamento (Pix ou estorno no
          cartão).
        </p>
        <h2 className="h3">Direito de arrependimento (7 dias)</h2>
        <p>
          Compras pela internet podem ser desistidas em até 7 dias depois do
          recebimento (Código de Defesa do Consumidor, art. 49), mesmo depois da
          impressão. Escreva para {contact(company)} com o número do pedido:
          combinamos a devolução dos adesivos e devolvemos o valor pago, frete
          incluído.
        </p>
        <h2 className="h3">Produto com defeito</h2>
        <p>
          Impressão, corte ou material com defeito, ou adesivo diferente do
          pedido: avise em até 90 dias do recebimento por {contact(company)},
          com fotos. Reimprimimos e reenviamos sem custo ou devolvemos o valor,
          como você preferir.
        </p>
      </>
    ),
  },
  privacidade: {
    title: "Política de privacidade",
    body: (company) => (
      <>
        <p>
          {company
            ? `${company.name} (CNPJ ${company.cnpj})`
            : "A Paster Stick"}{" "}
          é a controladora dos dados pessoais tratados neste site, conforme a
          Lei Geral de Proteção de Dados (Lei 13.709/2018). Dúvidas e pedidos:{" "}
          {contact(company)}.
        </p>
        <h2 className="h3">Quais dados e para quê</h2>
        <ul>
          <li>
            <strong>Conta</strong> (nome, e-mail, senha cifrada, os endereços
            que você guardar e, se você ativar, o segundo fator): para você
            entrar, acompanhar os pedidos e comprar sem digitar o endereço de
            novo.
          </li>
          <li>
            <strong>Pedidos</strong> (itens, endereço de entrega, valores e
            pagamentos): para cobrar, emitir a nota fiscal, produzir e entregar.
            O cartão é digitado direto no Mercado Pago: os dados dele nunca
            passam por nós.
          </li>
          <li>
            <strong>Artistas</strong> (nome artístico, CPF ou CNPJ e chave Pix,
            guardados cifrados): para publicar as artes e pagar os repasses.
          </li>
          <li>
            <strong>Segurança</strong> (endereço IP e registros de acesso): para
            proteger a conta e o pagamento contra fraude.
          </li>
        </ul>
        <h2 className="h3">Com quem compartilhamos</h2>
        <p>
          Só com quem precisa para o pedido acontecer: Mercado Pago (pagamento e
          antifraude), Melhor Envio e Correios (frete e entrega), o serviço de
          e-mail que envia as notificações e a hospedagem do site e dos
          arquivos. Os erros técnicos do site vão para o Sentry, que trata os
          dados fora do Brasil e recebe só o que ajuda a corrigir o erro (tela,
          navegador, versão do site), sem nome, e-mail, documento nem IP. Não
          vendemos dados nem usamos para publicidade.
        </p>
        <h2 className="h3">Por quanto tempo</h2>
        <p>
          A conta fica enquanto você quiser. Pedidos, notas fiscais e pagamentos
          ficam pelo prazo que a lei fiscal e o Código de Defesa do Consumidor
          exigem (em geral 5 anos), mesmo depois da exclusão da conta, sem o seu
          e-mail.
        </p>
        <ul>
          <li>
            Registros de acesso (data, hora e endereço IP de cada login): 6
            meses depois do fim da sessão, como manda o Marco Civil da Internet
            (Lei 12.965/2014, art. 15).
          </li>
          <li>
            Endereços guardados na conta: até você apagar ou excluir a conta.
          </li>
          <li>
            Carrinho de quem não entrou na conta: apagado depois de 60 dias sem
            uso.
          </li>
          <li>
            Links enviados por e-mail (confirmação, senha nova, acesso): só até
            vencerem, entre 10 minutos e 24 horas.
          </li>
        </ul>
        <h2 className="h3">Seus direitos</h2>
        <p>
          Em <Link href="/conta/privacidade">Privacidade e dados</Link> você
          baixa tudo o que guardamos sobre você e exclui a sua conta. Para
          corrigir dados, revogar consentimento ou tirar dúvidas, escreva para{" "}
          {contact(company)}. Você também pode reclamar à Autoridade Nacional de
          Proteção de Dados (ANPD).
        </p>
        <p>
          Sobre cookies, veja a{" "}
          <Link href="/politicas/cookies">política de cookies</Link>.
        </p>
      </>
    ),
  },
  cookies: {
    title: "Política de cookies",
    body: () => (
      <>
        <p>
          Usamos só cookies necessários para o site funcionar. Não há cookies de
          publicidade nem de estatísticas de terceiros, por isso não pedimos
          consentimento para eles.
        </p>
        <div
          className="table-wrap"
          role="region"
          aria-label="Cookies usados"
          tabIndex={0}
        >
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Cookie</th>
                <th scope="col">Para quê</th>
                <th scope="col">Duração</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>better-auth.session_token</td>
                <td>Manter você logado.</td>
                <td>Até sair ou expirar a sessão</td>
              </tr>
              <tr>
                <td>better-auth.two_factor</td>
                <td>
                  Lembrar o login entre a senha e o código do autenticador.
                </td>
                <td>Minutos</td>
              </tr>
              <tr>
                <td>ps_cart</td>
                <td>Guardar o carrinho de quem ainda não entrou na conta.</td>
                <td>60 dias</td>
              </tr>
              <tr>
                <td>ps_cep</td>
                <td>Lembrar o último CEP para calcular o frete.</td>
                <td>60 dias</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          No checkout e na página do pedido, o Mercado Pago carrega o script de
          segurança dele, que identifica o aparelho para prevenir fraude no
          pagamento (veja a política de privacidade do Mercado Pago).
        </p>
        <p>
          Você pode apagar os cookies no navegador; sem eles, o carrinho e o
          login se perdem.
        </p>
      </>
    ),
  },
};

export function generateStaticParams() {
  return Object.keys(POLICIES).map((politica) => ({ politica }));
}

export async function generateMetadata({
  params,
}: PageProps<"/politicas/[politica]">): Promise<Metadata> {
  const { politica } = await params;
  const policy = Object.hasOwn(POLICIES, politica) ? POLICIES[politica] : null;
  if (!policy) return {};
  return {
    title: `${policy.title} | Paster Stick`,
    alternates: { canonical: `/politicas/${politica}` },
  };
}

export default async function PolicyPage({
  params,
}: PageProps<"/politicas/[politica]">) {
  const { politica } = await params;
  const policy = Object.hasOwn(POLICIES, politica) ? POLICIES[politica] : null;
  if (!policy) notFound();
  const company = await getCompany();
  return (
    <article className="stack narrow policy">
      <h1>{policy.title}</h1>
      <p className="product-meta">Atualizada em {UPDATED_AT}</p>
      {policy.body(company)}
    </article>
  );
}
