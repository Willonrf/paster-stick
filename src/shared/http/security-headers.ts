/**
 * Cabeçalhos de segurança de todas as respostas (next.config.ts).
 *
 * CSP: o Next.js injeta scripts inline (dados do RSC) e o build usa CSS
 * inline (`inlineCss`); nonce exigiria renderizar tudo dinamicamente, então
 * scripts e estilos inline ficam liberados e o resto fechado: só o próprio
 * site, o Mercado Pago (SDK do Brick, security.js, iframes e APIs dele) e o
 * R2 (upload direto e leitura por URL assinada) e o Sentry. Imagens aceitam qualquer
 * https (foto do artista e mockups por endereço).
 */
const MERCADO_PAGO = [
  "https://*.mercadopago.com",
  "https://*.mercadopago.com.br",
  "https://*.mercadolibre.com",
  "https://*.mercadolivre.com",
  "https://*.mlstatic.com",
];
const R2 = "https://*.r2.cloudflarestorage.com";
/** Envio de erros do navegador ao Sentry (NEXT_PUBLIC_SENTRY_DSN). */
const SENTRY = ["https://*.ingest.sentry.io", "https://*.ingest.us.sentry.io"];

/**
 * Páginas já dinâmicas que lidam com dinheiro, conta ou dado pessoal: nelas
 * o proxy gera um nonce por requisição e a CSP bloqueia script inline sem ele
 * (avaliação em docs/seguranca/csp.md). A vitrine estática fica como está.
 */
export const NONCE_PATHS = ["/checkout", "/conta", "/creatorzone", "/adm"];

export const usesNonce = (pathname: string) =>
  NONCE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

export function contentSecurityPolicy({
  dev,
  framedBySelf = false,
  nonce,
}: {
  dev: boolean;
  /** Arquivo aberto num iframe do próprio site (PDF do lote). */
  framedBySelf?: boolean;
  /**
   * Com nonce: só roda script com ele ou carregado por um que tenha
   * ('strict-dynamic', que é como o SDK do Mercado Pago entra). O
   * 'unsafe-inline' e as origens ficam só para navegador antigo, que não
   * entende nonce; os atuais os ignoram.
   */
  nonce?: string;
}) {
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    // 'unsafe-eval' só no desenvolvimento (React Refresh)
    "script-src": [
      "'self'",
      ...(nonce ? [`'nonce-${nonce}'`, "'strict-dynamic'"] : []),
      "'unsafe-inline'",
      ...(dev ? ["'unsafe-eval'"] : []),
      "https://sdk.mercadopago.com",
      ...MERCADO_PAGO,
    ],
    "style-src": ["'self'", "'unsafe-inline'", ...MERCADO_PAGO],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:", ...MERCADO_PAGO],
    "connect-src": ["'self'", R2, ...SENTRY, ...MERCADO_PAGO],
    // 'self': a tela do lote imprime o PDF num iframe do próprio site
    "frame-src": ["'self'", ...MERCADO_PAGO],
    "worker-src": ["'self'", "blob:"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": [framedBySelf ? "'self'" : "'none'"],
  };
  // Sem upgrade-insecure-requests: o build roda em http://localhost no E2E e
  // nas medições; em produção o HSTS já força https
  return Object.entries(directives)
    .map(([name, values]) => `${name} ${values.join(" ")}`)
    .join("; ");
}

export function securityHeaders({
  dev,
  framedBySelf = false,
}: {
  dev: boolean;
  framedBySelf?: boolean;
}) {
  return [
    {
      key: "Content-Security-Policy",
      value: contentSecurityPolicy({ dev, framedBySelf }),
    },
    // 2 anos, com subdomínios (o navegador ignora em http://localhost)
    {
      key: "Strict-Transport-Security",
      value: "max-age=63072000; includeSubDomains; preload",
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: framedBySelf ? "SAMEORIGIN" : "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    {
      key: "Permissions-Policy",
      value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
    },
  ];
}
