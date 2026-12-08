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
