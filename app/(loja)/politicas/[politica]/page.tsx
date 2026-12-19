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
  termos: {
    title: "Termos de uso e condições de venda",
    body: (company) => (
      <>
        <p>
          Estes termos valem para quem navega e compra em pasterstick.com.br,
          site de{" "}
          {company
            ? `${company.name} (CNPJ ${company.cnpj}), ${company.address}`
            : "Paster Stick"}
          . Ao finalizar uma compra, você aceita os termos em vigor naquele
          momento. Dúvidas: {contact(company)}.
        </p>
        <h2 className="h3">Conta</h2>
        <p>
          Para comprar é preciso uma conta, criada no próprio checkout. Você
          responde pelo uso da sua senha e pode ligar a verificação em duas
          etapas em <Link href="/conta/seguranca">Segurança</Link>. Avisamos por
          e-mail quando a senha, o e-mail ou a verificação em duas etapas mudam.
          Podemos suspender a conta usada em fraude ou para prejudicar outras
          pessoas.
        </p>
        <h2 className="h3">Produtos e preços</h2>
        <ul>
          <li>
            Os adesivos são produzidos sob demanda: a foto mostra a arte com uma
            marca d’água que não sai na impressão, e pode haver pequena
            diferença de cor entre a tela e o papel.
          </li>
          <li>
            Preços em reais (R$), com os descontos e o frete mostrados antes de
            finalizar. Vale o preço da hora da compra: mudanças depois não
            alteram o pedido feito.
          </li>
          <li>Entregamos só no Brasil.</li>
        </ul>
        <h2 className="h3">Pagamento</h2>
        <p>
          Pelo Mercado Pago: Pix (o QR Code vale 30 minutos; sem pagamento, o
          pedido expira) ou cartão de crédito ou débito, com as parcelas
          mostradas no checkout. Os dados do cartão vão direto ao Mercado Pago e
          nunca passam por nós.
        </p>
        <h2 className="h3">Produção e entrega</h2>
        <p>
          A produção começa depois da confirmação do pagamento e da emissão da
          nota fiscal. O prazo de produção é o mostrado no produto, no carrinho
          e no e-mail do pedido; o prazo dos Correios (PAC ou SEDEX) soma-se a
          ele. Você acompanha cada etapa, e o rastreio, em{" "}
          <Link href="/conta/pedidos">Meus pedidos</Link>.
        </p>
        <h2 className="h3">Cancelamento, arrependimento e defeito</h2>
        <p>
          O cancelamento é livre até o pedido entrar em impressão; o direito de
          arrependimento de 7 dias depois do recebimento (CDC, art. 49) e a
          troca por defeito seguem a{" "}
          <Link href="/politicas/trocas">política de trocas e devoluções</Link>.
        </p>
        <h2 className="h3">Artes e direitos autorais</h2>
        <p>
          Cada arte pertence ao artista que a criou e é vendida aqui com a
          autorização dele. A compra dá direito ao uso dos adesivos, não à
          reprodução da arte: copiar, imprimir ou revender a arte (inclusive as
          imagens do site) depende de autorização do artista. Artistas parceiros
          seguem também o termo de parceria aceito no envio de cada arte.
        </p>
        <h2 className="h3">Dados pessoais</h2>
        <p>
          O que guardamos e por quanto tempo está na{" "}
          <Link href="/politicas/privacidade">política de privacidade</Link>.
        </p>
        <h2 className="h3">Mudanças e foro</h2>
        <p>
          Podemos atualizar estes termos; a data no topo mostra a última versão,
          e o pedido já feito segue a versão em vigor quando foi feito. Vale a
          lei brasileira, e você pode resolver qualquer conflito no foro do seu
          domicílio (CDC).
        </p>
      </>
    ),
  },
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
          impressão. Abra um chamado em{" "}
          <Link href="/ajuda/contato">Fale com a gente</Link> com o assunto
          “Arrependimento” e o pedido: combinamos a devolução dos adesivos e
          devolvemos o valor pago, frete incluído.
        </p>
        <h2 className="h3">Produto com defeito</h2>
        <p>
          Impressão, corte ou material com defeito, ou adesivo diferente do
          pedido: avise em até 90 dias do recebimento por {contact(company)},
          com fotos, ou abra um chamado em{" "}
          <Link href="/ajuda/contato">Fale com a gente</Link> (assunto “Troca ou
          defeito”) e combinamos o envio das fotos. Reimprimimos e reenviamos
          sem custo ou devolvemos o valor, como você preferir.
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
            <strong>Atendimento</strong> (nome, e-mail, o pedido escolhido e as
            mensagens): para responder o seu chamado e registrar a reclamação,
            como manda o Código de Defesa do Consumidor.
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
            Chamados do atendimento: 5 anos depois de encerrados (prazo do
            Código de Defesa do Consumidor). Se você excluir a conta, eles ficam
            sem o seu nome e e-mail.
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
