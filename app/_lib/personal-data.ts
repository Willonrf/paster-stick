import "server-only";
import { getMyArtistProfile } from "@/modules/creator";
import { listMyArtworks } from "@/modules/curation";
import { getMyAccountData, type CurrentUser } from "@/modules/identity";
import {
  getCustomerOrder,
  listCustomerOrders,
  listSavedAddresses,
} from "@/modules/ordering";
import { listOrderPayments } from "@/modules/payment";
import {
  SUBJECT_LABELS,
  STATUS_LABELS,
  formatProtocol,
  getMyTicket,
  listMyTickets,
} from "@/modules/support";
import { maskCpf, maskPhone } from "@/shared/documents";

/**
 * Exportação dos dados pessoais (LGPD, art. 18, II e V): conta, endereços
 * guardados, pedidos com endereço e pagamentos, chamados do atendimento e,
 * para artistas, perfil e artes. Montada a partir
 * das APIs públicas de cada módulo, sempre com a sessão da própria pessoa.
 * Documento e chave Pix do artista, CPF e telefone dos pedidos saem
 * mascarados.
 */
export async function collectPersonalData(user: CurrentUser, now: Date) {
  const account = await getMyAccountData(user);
  const addresses = await listSavedAddresses(user);
  const summaries = await listCustomerOrders(user);
  const orders = await Promise.all(
    summaries.map(async ({ id }) => {
      const [order, payments] = await Promise.all([
        getCustomerOrder(user, id),
        listOrderPayments(user, id),
      ]);
      if (!order) return null;
      return {
        numero: order.number,
        status: order.status,
        criadoEm: order.createdAt,
        nome: order.customerName,
        email: order.customerEmail,
        endereco: order.address,
        cpf: order.buyer && maskCpf(order.buyer.document),
        telefone: order.buyer && maskPhone(order.buyer.phone),
        itens: order.items.map((item) => ({
          adesivo: item.productName,
          tamanho: item.size,
          material: item.material,
          quantidade: item.quantity,
          totalCentavos: item.totalCents,
        })),
        totalCentavos: order.totalCents,
        historico: order.history.map((h) => ({
          status: h.to,
          em: h.at,
        })),
        pagamentos: payments.map((p) => ({
          meio: p.method,
          status: p.status,
          valorCentavos: p.amountCents,
          parcelas: p.installments,
          criadoEm: p.createdAt,
        })),
      };
    }),
  );
  const tickets = await Promise.all(
    (await listMyTickets(user)).map((t) => getMyTicket(user, t.number)),
  );
  const isArtist = user.roles.includes("ARTISTA");
  const [artist, artworks] = isArtist
    ? await Promise.all([getMyArtistProfile(user), listMyArtworks(user)])
    : [null, []];

  return {
    geradoEm: now.toISOString(),
    controlador: "Paster Stick",
    conta: account && {
      id: account.id,
      nome: account.name,
      email: account.email,
      emailVerificado: account.emailVerified,
      cadastradaEm: account.createdAt,
      papeis: account.roles,
      verificacaoEmDuasEtapas: account.twoFactorEnabled,
    },
    enderecos: addresses.map((entry) => ({
      apelido: entry.label,
      padrao: entry.isDefault,
      ...entry.address,
      guardadoEm: entry.createdAt,
    })),
    pedidos: orders.filter((o) => o !== null),
    chamados: tickets
      .filter((t) => t !== null)
      .map((t) => ({
        protocolo: formatProtocol(t.number),
        assunto: SUBJECT_LABELS[t.subject],
        situacao: STATUS_LABELS[t.status],
        abertoEm: t.createdAt,
        mensagens: t.messages.map((m) => ({
          de: m.author === "EQUIPE" ? "Paster Stick" : "Você",
          em: m.createdAt,
          texto: m.body,
        })),
      })),
    ...(isArtist && {
      artista: artist && {
        nomeArtistico: artist.displayName,
        endereco: `/artistas/${artist.slug}`,
        bio: artist.bio,
        foto: artist.avatarUrl,
        redes: artist.socialLinks,
        documento: artist.maskedDocument,
        chavePix: artist.maskedPixKey,
        comissaoBasisPoints: artist.commissionBps,
        termoAceito: artist.termsVersion,
        termoAceitoEm: artist.termsAcceptedAt,
      },
      artes: artworks.map((a) => ({
        titulo: a.title,
        status: a.status,
        formato: a.format,
        enviadaEm: a.submittedAt,
        comentarioDaCuradoria: a.lastComment,
      })),
    }),
  };
}
