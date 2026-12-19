export interface EmailContent {
  subject: string;
  html: string;
  text: string;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** Layout comum: cores da marca inline, porque clientes de e-mail ignoram CSS externo. */
export function layout(title: string, paragraphs: string[]): string {
  const body = paragraphs
    .map((p) => `<p style="margin:0 0 16px;color:#5B5470">${escapeHtml(p)}</p>`)
    .join("");
  return `<div style="background:#FAF8FF;padding:32px;font-family:Arial,sans-serif;line-height:1.6">
<div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E4DDF7;border-radius:16px;padding:32px">
<p style="margin:0 0 24px;color:#6D28D9;font-weight:700;font-size:20px">Paster Stick</p>
<h1 style="margin:0 0 16px;color:#1E1B2E;font-size:24px">${escapeHtml(title)}</h1>
${body}
</div></div>`;
}

export function welcomeEmail({ name }: { name: string }): EmailContent {
  const firstName = name.trim().split(/\s+/)[0] || "olá";
  const title = `Boas-vindas, ${firstName}!`;
  const paragraphs = [
    "Sua conta na Paster Stick foi criada.",
    "Aqui cada adesivo carrega uma arte feita por gente de verdade. Na era da IA, o que é humano vale ainda mais.",
    "Se não foi você quem criou esta conta, responda este e-mail.",
  ];
  return {
    subject: "Boas-vindas à Paster Stick",
    html: layout(title, paragraphs),
    text: [title, ...paragraphs].join("\n\n"),
  };
}

export function magicLinkEmail({ url }: { url: string }): EmailContent {
  const title = "Seu link de acesso";
  const paragraphs = [
    "Use o link abaixo para entrar na sua conta. Ele vale por 10 minutos e só pode ser usado uma vez.",
    "Se você não pediu este acesso, ignore este e-mail.",
  ];
  const button = `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#FACC15;color:#1E1B2E;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:700">Entrar na Paster Stick</a></p>`;
  return {
    subject: "Seu link de acesso à Paster Stick",
    html: layout(title, paragraphs).replace("</h1>", `</h1>${button}`),
    text: [title, paragraphs[0], url, paragraphs[1]].join("\n\n"),
  };
}

/** Botão amarelo (CTA) com o link, para os e-mails de autenticação. */
function linkButton(url: string, label: string) {
  return `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#FACC15;color:#1E1B2E;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:700">${escapeHtml(label)}</a></p>`;
}

export function verifyEmailEmail({ url }: { url: string }): EmailContent {
  const title = "Confirme seu e-mail";
  const paragraphs = [
    "Falta confirmar que este e-mail é seu. É ele que recebe a confirmação dos pedidos e o código de rastreio. O link vale por 24 horas.",
    "Se você não criou uma conta na Paster Stick, ignore este e-mail.",
  ];
  return {
    subject: "Confirme seu e-mail na Paster Stick",
    html: layout(title, paragraphs).replace(
      "</h1>",
      `</h1>${linkButton(url, "Confirmar e-mail")}`,
    ),
    text: [title, paragraphs[0], url, paragraphs[1]].join("\n\n"),
  };
}

/** Troca de e-mail (/conta/dados): vai para o endereço novo, que só vale depois do link. */
export function confirmEmailChangeEmail({
  url,
}: {
  url: string;
}): EmailContent {
  const title = "Confirme o novo e-mail";
  const paragraphs = [
    "Pediram para usar este e-mail na conta da Paster Stick. Ele só passa a valer depois que você confirmar pelo link, que vale por 24 horas. A partir daí, é com ele que você entra e recebe os avisos da conta.",
    "Se não foi você, ignore este e-mail: nada muda na conta.",
  ];
  return {
    subject: "Confirme o novo e-mail da sua conta na Paster Stick",
    html: layout(title, paragraphs).replace(
      "</h1>",
      `</h1>${linkButton(url, "Confirmar o novo e-mail")}`,
    ),
    text: [title, paragraphs[0], url, paragraphs[1]].join("\n\n"),
  };
}

export function resetPasswordEmail({ url }: { url: string }): EmailContent {
  const title = "Redefinir a senha";
  const paragraphs = [
    "Recebemos um pedido para criar uma senha nova para a sua conta. O link vale por 30 minutos e só pode ser usado uma vez. Ao trocar a senha, todos os acessos abertos são encerrados.",
    "Se você não pediu, ignore este e-mail: a senha atual continua valendo.",
  ];
  return {
    subject: "Redefinir a senha da Paster Stick",
    html: layout(title, paragraphs).replace(
      "</h1>",
      `</h1>${linkButton(url, "Criar uma senha nova")}`,
    ),
    text: [title, paragraphs[0], url, paragraphs[1]].join("\n\n"),
  };
}

/** Status do pedido como o cliente lê no e-mail (mesmos estados do ordering). */
const ORDER_MESSAGES: Record<string, { title: string; body: string }> = {
  AGUARDANDO_PAGAMENTO: {
    title: "Recebemos seu pedido",
    body: "Falta só o pagamento. O Pix vale por 30 minutos; depois disso o pedido expira.",
  },
  PAGO: {
    title: "Pagamento confirmado",
    body: "Seu pedido entrou na fila. Avisaremos a cada etapa da produção.",
  },
  FATURADO: {
    title: "Nota fiscal emitida",
    body: "A nota fiscal do seu pedido foi emitida e ele segue para impressão.",
  },
  EM_PRODUCAO: {
    title: "Seu pedido está em produção",
    body: "Seus adesivos estão sendo impressos e cortados com cuidado.",
  },
  PRONTO_PARA_ENVIO: {
    title: "Pedido pronto para envio",
    body: "Seus adesivos passaram pela conferência e serão postados em breve.",
  },
  ENTREGUE: {
    title: "Pedido entregue",
    body: "Esperamos que goste dos adesivos! Qualquer problema, responda este e-mail.",
  },
  CANCELADO: {
    title: "Pedido cancelado",
    body: "Seu pedido foi cancelado. Se houve pagamento, o reembolso é feito pelo mesmo meio.",
  },
  EXPIRADO: {
    title: "Pedido expirado",
    body: "Não recebemos o pagamento no prazo e o pedido expirou. Os adesivos continuam na loja para uma nova compra.",
  },
  REEMBOLSADO: {
    title: "Pedido reembolsado",
    body: "O valor do pedido foi devolvido pelo mesmo meio de pagamento.",
  },
};

const button = (url: string, label: string) =>
  `<p style="margin:24px 0"><a href="${escapeHtml(url)}" style="background:#FACC15;color:#1E1B2E;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:700">${escapeHtml(label)}</a></p>`;

/** E-mail de mudança de status do pedido; null para status sem aviso. */
export function orderStatusEmail(input: {
  name: string;
  number: number;
  status: string;
  reason: string | null;
  orderUrl: string;
}): EmailContent | null {
  const message = ORDER_MESSAGES[input.status];
  if (!message) return null;
  const firstName = input.name.trim().split(/\s+/)[0] || "olá";
  const title = `${message.title} (#${input.number})`;
  const paragraphs = [
    `Oi, ${firstName}!`,
    message.body,
    ...(input.reason ? [`Motivo: ${input.reason}`] : []),
  ];
  return {
    subject: `Pedido #${input.number}: ${message.title.toLowerCase()}`,
    html: layout(title, paragraphs).replace(
      /<\/div><\/div>$/,
      `${button(input.orderUrl, "Ver pedido")}</div></div>`,
    ),
    text: [title, ...paragraphs, input.orderUrl].join("\n\n"),
  };
}

/** Pedido postado (evento `pedido.enviado`), com o código de rastreio. */
export function orderShippedEmail(input: {
  name: string;
  number: number;
  service: string;
  trackingCode: string;
  trackingUrl: string;
  orderUrl: string;
}): EmailContent {
  const firstName = input.name.trim().split(/\s+/)[0] || "olá";
  const title = `Pedido enviado (#${input.number})`;
  const paragraphs = [
    `Oi, ${firstName}!`,
    `Seus adesivos foram postados pelos Correios (${input.service}).`,
    `Código de rastreio: ${input.trackingCode}`,
  ];
  return {
    subject: `Pedido #${input.number}: pedido enviado`,
    html: layout(title, paragraphs).replace(
      /<\/div><\/div>$/,
      `${button(input.trackingUrl, "Rastrear entrega")}</div></div>`,
    ),
    text: [title, ...paragraphs, input.trackingUrl, input.orderUrl].join(
      "\n\n",
    ),
  };
}

export function paymentRejectedEmail(input: {
  name: string;
  number: number;
  message: string;
  orderUrl: string;
}): EmailContent {
  const firstName = input.name.trim().split(/\s+/)[0] || "olá";
  const title = `Pagamento não aprovado (#${input.number})`;
  const paragraphs = [
    `Oi, ${firstName}!`,
    input.message,
    "O pedido continua reservado até o fim do prazo de pagamento.",
  ];
  return {
    subject: `Pedido #${input.number}: pagamento não aprovado`,
    html: layout(title, paragraphs).replace(
      /<\/div><\/div>$/,
      `${button(input.orderUrl, "Tentar de novo")}</div></div>`,
    ),
    text: [title, ...paragraphs, input.orderUrl].join("\n\n"),
  };
}

/** Mensagem ao artista por status da arte (mesmos estados do curation). */
const ARTWORK_MESSAGES: Record<string, { subject: string; body: string }> = {
  ENVIADA: {
    subject: "recebemos sua arte",
    body: "Sua arte chegou à curadoria. Avisamos por e-mail a cada etapa.",
  },
  EM_REVISAO: {
    subject: "em revisão",
    body: "A curadoria está olhando sua arte agora.",
  },
  AJUSTES_SOLICITADOS: {
    subject: "a curadoria pediu ajustes",
    body: "Faltam alguns ajustes para a arte seguir. Veja o comentário abaixo e reenvie pela sua área.",
  },
  APROVADA: {
    subject: "arte aprovada",
    body: "Sua arte foi aprovada! Agora preparamos o produto para a loja.",
  },
  REJEITADA: {
    subject: "arte não aprovada",
    body: "Desta vez a arte não foi aprovada pela curadoria. Veja o motivo abaixo.",
  },
  PUBLICADA: {
    subject: "sua arte está na loja",
    body: "O adesivo com a sua arte já está à venda na Paster Stick.",
  },
  DESPUBLICADA: {
    subject: "sua arte saiu da loja",
    body: "O adesivo com a sua arte deixou de ser vendido na loja.",
  },
};

/** E-mail ao artista a cada mudança de status da arte; null sem aviso. */
export function artworkStatusEmail(input: {
  name: string;
  title: string;
  from: string | null;
  to: string;
  comment: string | null;
  artworkUrl: string;
}): EmailContent | null {
  const message =
    input.to === "EM_REVISAO" && input.from === "AJUSTES_SOLICITADOS"
      ? {
          subject: "recebemos a nova versão",
          body: "A nova versão da sua arte voltou para a revisão da curadoria.",
        }
      : ARTWORK_MESSAGES[input.to];
  if (!message) return null;
  const firstName = input.name.trim().split(/\s+/)[0] || "olá";
  const title = `“${input.title}”: ${message.subject}`;
  const paragraphs = [
    `Oi, ${firstName}!`,
    message.body,
    ...(input.comment ? [`Comentário da curadoria: ${input.comment}`] : []),
  ];
  return {
    subject: `Sua arte “${input.title}”: ${message.subject}`,
    html: layout(title, paragraphs).replace(
      /<\/div><\/div>$/,
      `${button(input.artworkUrl, "Ver minha arte")}</div></div>`,
    ),
    text: [title, ...paragraphs, input.artworkUrl].join("\n\n"),
  };
}

/** Aviso à equipe: arte nova (ou reenviada) esperando a curadoria. */
export function artworkSubmittedEmail(input: {
  artistName: string;
  title: string;
  submission: number;
  reviewUrl: string;
}): EmailContent {
  const resent = input.submission > 1;
  const title = resent
    ? `Arte reenviada: “${input.title}”`
    : `Nova arte na curadoria: “${input.title}”`;
  const paragraphs = [
    resent
      ? `${input.artistName} mandou a versão ${input.submission} depois dos ajustes pedidos.`
      : `${input.artistName} enviou uma arte para a curadoria.`,
    "Confira proporção, resolução, autoria e conteúdo antes de aprovar.",
  ];
  return {
    subject: title,
    html: layout(title, paragraphs).replace(
      /<\/div><\/div>$/,
      `${button(input.reviewUrl, "Abrir a curadoria")}</div></div>`,
    ),
    text: [title, ...paragraphs, input.reviewUrl].join("\n\n"),
  };
}

/** "joana@exemplo.com" → "j***@exemplo.com": o aviso não entrega o e-mail novo inteiro. */
export function maskEmail(email: string) {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email[0]}***${email.slice(at)}`;
}

const firstNameOf = (name: string) => name.trim().split(/\s+/)[0] || "olá";

/** Aviso de mudança na conta (AS3): o que mudou e o que fazer se não foi você. */
function accountAlert({
  name,
  subject,
  title,
  what,
  ifNotYou,
}: {
  name: string;
  subject: string;
  title: string;
  what: string;
  ifNotYou: string;
}): EmailContent {
  const paragraphs = [
    `Olá, ${firstNameOf(name)}.`,
    what,
    "Se foi você, não precisa fazer nada.",
    `Se não foi você: ${ifNotYou}`,
  ];
  return {
    subject,
    html: layout(title, paragraphs),
    text: [title, ...paragraphs].join("\n\n"),
  };
}

export function passwordChangedEmail({
  name,
  siteUrl,
}: {
  name: string;
  siteUrl: string;
}): EmailContent {
  return accountAlert({
    name,
    subject: "A senha da sua conta na Paster Stick foi trocada",
    title: "Sua senha foi trocada",
    what: "A senha da sua conta na Paster Stick acabou de ser trocada.",
    ifNotYou: `crie uma senha nova agora em ${siteUrl}/esqueci-a-senha. Ela desconecta todos os aparelhos.`,
  });
}

export function emailChangedEmail({
  name,
  newEmail,
  siteUrl,
}: {
  name: string;
  newEmail: string;
  siteUrl: string;
}): EmailContent {
  return accountAlert({
    name,
    subject: "O e-mail da sua conta na Paster Stick foi trocado",
    title: "O e-mail da sua conta mudou",
    what: `A sua conta na Paster Stick passou a usar o e-mail ${maskEmail(newEmail)}. Este endereço não recebe mais os avisos da conta.`,
    ifNotYou: `fale com a gente pela central de ajuda (${siteUrl}/ajuda) respondendo com este e-mail, para recuperarmos a conta.`,
  });
}

export function twoFactorDisabledEmail({
  name,
  siteUrl,
}: {
  name: string;
  siteUrl: string;
}): EmailContent {
  return accountAlert({
    name,
    subject: "A verificação em duas etapas foi desligada na sua conta",
    title: "Verificação em duas etapas desligada",
    what: `A verificação em duas etapas da sua conta na Paster Stick foi desligada (pela equipe, quando você perde o autenticador, ou com a sua senha). Ative de novo em ${siteUrl}/conta/seguranca.`,
    ifNotYou: `crie uma senha nova em ${siteUrl}/esqueci-a-senha e fale com a gente pela central de ajuda (${siteUrl}/ajuda).`,
  });
}

export function payoutDetailsChangedEmail({
  name,
  pixKey,
  siteUrl,
}: {
  name: string;
  /** Mascarada. */
  pixKey: string;
  siteUrl: string;
}): EmailContent {
  return accountAlert({
    name,
    subject: "Os seus dados de repasse na Paster Stick foram alterados",
    title: "Dados de repasse alterados",
    what: `Os dados de repasse da sua conta de artista foram alterados. Os próximos repasses vão para a chave Pix ${pixKey}.`,
    ifNotYou: `troque a senha em ${siteUrl}/esqueci-a-senha e fale com a gente pela central de ajuda (${siteUrl}/ajuda) antes do próximo repasse.`,
  });
}

/** Central de atendimento (L1): protocolo recebido. Sem o texto digitado. */
export function ticketOpenedEmail({
  protocol,
  subject,
  ticketUrl,
}: {
  protocol: string;
  subject: string;
  /** Link do chamado na conta; null para quem abriu sem conta. */
  ticketUrl: string | null;
}): EmailContent {
  const title = `Recebemos o seu chamado ${protocol}`;
  const paragraphs = [
    `Assunto: ${subject}.`,
    "Respondemos em até 5 dias, por este e-mail. Guarde o protocolo: ele identifica a sua conversa com a gente.",
    ticketUrl
      ? `Você acompanha o chamado em ${ticketUrl}.`
      : "Se você não abriu este chamado, ignore esta mensagem.",
  ];
  return {
    subject: `Chamado ${protocol} recebido | Paster Stick`,
    html: layout(title, paragraphs),
    text: [title, ...paragraphs].join("\n\n"),
  };
}

/** A equipe respondeu o chamado. */
export function ticketAnsweredEmail({
  name,
  protocol,
  message,
  ticketUrl,
}: {
  name: string;
  protocol: string;
  message: string;
  ticketUrl: string | null;
}): EmailContent {
  const title = `Resposta ao chamado ${protocol}`;
  const answer = message
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const after = ticketUrl
    ? `Para continuar a conversa, responda em ${ticketUrl}.`
    : "Para continuar a conversa, abra um novo chamado na central de ajuda informando este protocolo.";
  const paragraphs = [`Olá, ${firstNameOf(name)}.`, ...answer, after];
  return {
    subject: `Resposta ao chamado ${protocol} | Paster Stick`,
    html: layout(title, paragraphs),
    text: [title, ...paragraphs].join("\n\n"),
  };
}
