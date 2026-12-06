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
