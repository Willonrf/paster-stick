/**
 * Conferência das variáveis de ambiente de produção (`npm run env:check`),
 * antes do deploy: o que falta, o que está no formato errado e os atalhos de
 * teste que não podem ir para produção. Só lê o objeto recebido (sem rede).
 */
import { MIN_TOKEN_LENGTH } from "./http/bearer";

export type EnvTarget = "web" | "worker";

export interface EnvReport {
  errors: string[];
  warnings: string[];
}

type Env = Record<string, string | undefined>;

/** Atalhos de desenvolvimento e E2E: em produção, cada um abre uma brecha. */
const TEST_SWITCHES: Record<string, [string, string]> = {
  PAYMENT_GATEWAY: ["simulado", 'o "Simular Pix pago" daria pedido de graça'],
  FILE_STORAGE: ["local", "os arquivos iriam para o disco do servidor"],
  SHIPPING_QUOTER: [
    "tabela",
    "o frete sairia da tabela local e a etiqueta seria simulada",
  ],
  MAIL_TRANSPORT: ["console", "nenhum e-mail sairia"],
  AUTH_RATE_LIMIT: ["off", "o login ficaria sem limite de tentativas"],
  PASSWORD_BREACH_CHECK: [
    "off",
    "senhas que aparecem em vazamentos seriam aceitas",
  ],
};

const PRODUCTION_MELHOR_ENVIO = "https://melhorenvio.com.br";

function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** Banco: URL postgres; no pooler do Supabase, porta e SSL de cada uso. */
function checkDatabase(
  name: string,
  value: string,
  expectedPort: string,
  mode: string,
  report: EnvReport,
) {
  const url = parseUrl(value);
  if (!url || !/^postgres(ql)?:$/.test(url.protocol)) {
    report.errors.push(`${name}: precisa ser uma URL postgres://.`);
    return;
  }
  if (["localhost", "127.0.0.1"].includes(url.hostname)) {
    report.errors.push(
      `${name}: aponta para um banco local (${url.hostname}).`,
    );
  }
  if (url.hostname.endsWith(".pooler.supabase.com")) {
    if (url.port !== expectedPort) {
      report.errors.push(
        `${name}: no Supabase use o pooler em modo ${mode} (porta ${expectedPort}), não ${url.port || "a padrão"}.`,
      );
    }
    if (url.searchParams.get("sslmode") !== "require") {
      report.errors.push(
        `${name}: falta ?sslmode=require (com uselibpqcompat=true).`,
      );
    } else if (url.searchParams.get("uselibpqcompat") !== "true") {
      report.warnings.push(
        `${name}: falta uselibpqcompat=true junto do sslmode=require.`,
      );
    }
  } else if (url.searchParams.get("sslmode") !== "require") {
    report.warnings.push(`${name}: sem sslmode=require (conexão sem TLS?).`);
  }
}

/** Confere o ambiente de produção do site (Vercel) ou do worker (Render). */
export function checkEnvironment(env: Env, target: EnvTarget): EnvReport {
  const report: EnvReport = { errors: [], warnings: [] };
  const value = (name: string) => env[name]?.trim() || undefined;
  const required = (name: string, why: string) => {
    const v = value(name);
    if (!v) report.errors.push(`${name}: obrigatória (${why}).`);
    return v;
  };
  const web = target === "web";

  for (const [name, [forbidden, risk]] of Object.entries(TEST_SWITCHES)) {
    if (value(name) === forbidden) {
      report.errors.push(`${name}=${forbidden} é só para teste: ${risk}.`);
    }
  }

  const database = required("DATABASE_URL", "banco de dados");
  if (database)
    checkDatabase("DATABASE_URL", database, "6543", "transação", report);
  if (web) {
    const migration = required(
      "MIGRATION_DATABASE_URL",
      "o build de produção aplica as migrações",
    );
    if (migration) {
      checkDatabase(
        "MIGRATION_DATABASE_URL",
        migration,
        "5432",
        "sessão",
        report,
      );
      if (migration === database) {
        report.warnings.push(
          "MIGRATION_DATABASE_URL igual à DATABASE_URL: no Supabase, as migrações pedem o modo sessão (porta 5432).",
        );
      }
    }
    const secret = required("BETTER_AUTH_SECRET", "assina as sessões");
    if (secret && secret.length < 32) {
      report.errors.push(
        "BETTER_AUTH_SECRET: curta demais (gere com openssl rand -base64 32).",
      );
    }
    // Rotação (docs/operacao.md): versão:segredo, a primeira é a atual
    const rotation = value("BETTER_AUTH_SECRETS");
    if (rotation) {
      const entries = rotation.split(",").map((entry) => entry.trim());
      if (entries.some((entry) => !/^\d+:.{32,}$/.test(entry))) {
        report.errors.push(
          "BETTER_AUTH_SECRETS: use versao:segredo separados por vírgula, cada segredo com 32+ caracteres.",
        );
      }
    }
  }

  const site = required(
    "BETTER_AUTH_URL",
    "endereço público do site e dos links dos e-mails",
  );
  if (site) {
    const url = parseUrl(site);
    if (!url || url.protocol !== "https:") {
      report.errors.push("BETTER_AUTH_URL: precisa ser https://.");
    } else {
      if (url.pathname !== "/" || url.search) {
        report.errors.push(
          "BETTER_AUTH_URL: só a origem (https://dominio), sem caminho.",
        );
      }
      if (/\.vercel\.app$|localhost|\.app\.github\.dev$/.test(url.hostname)) {
        report.warnings.push(
          `BETTER_AUTH_URL: ${url.hostname} não parece o domínio definitivo (canonical, sitemap e e-mails usam este endereço).`,
        );
      }
    }
  }

  const key = required(
    "DATA_ENCRYPTION_KEY",
    "cifra CPF/CNPJ e chave Pix; a mesma em todos os ambientes que leem o banco",
  );
  if (key && Buffer.from(key, "base64").length !== 32) {
    report.errors.push(
      "DATA_ENCRYPTION_KEY: precisa ter 32 bytes em base64 (openssl rand -base64 32).",
    );
  }
  const previousKey = value("DATA_ENCRYPTION_KEY_PREVIOUS");
  if (previousKey) {
    if (Buffer.from(previousKey, "base64").length !== 32) {
      report.errors.push(
        "DATA_ENCRYPTION_KEY_PREVIOUS: precisa ter 32 bytes em base64.",
      );
    } else if (previousKey === key) {
      report.errors.push(
        "DATA_ENCRYPTION_KEY_PREVIOUS: igual à atual; na troca, a atual é a nova e esta é a antiga.",
      );
    } else {
      report.warnings.push(
        "DATA_ENCRYPTION_KEY_PREVIOUS: troca de chave em andamento; rode npm run crypto:reencrypt e depois tire esta variável.",
      );
    }
  }

  for (const name of [
    "R2_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
    "R2_BUCKET",
  ]) {
    required(
      name,
      web
        ? "artes e arquivos dos lotes no R2"
        : "o worker gera os derivados das artes e os arquivos dos lotes",
    );
  }

  const resend = required("RESEND_API_KEY", "envio de e-mails");
  if (resend && !resend.startsWith("re_")) {
    report.warnings.push(
      "RESEND_API_KEY: não começa com re_ (é uma chave do Resend?).",
    );
  }
  if (!value("MAIL_FROM")) {
    report.warnings.push(
      "MAIL_FROM: vazia, os e-mails saem de nao-responda@pasterstick.com.br (o domínio precisa estar verificado no Resend).",
    );
  }

  const token = required(
    "MP_ACCESS_TOKEN",
    web
      ? "cobranças do Mercado Pago"
      : "cancelamento e reembolso das cobranças",
  );
  if (token?.startsWith("TEST-")) {
    report.errors.push(
      "MP_ACCESS_TOKEN: credencial de teste (TEST-); em produção use a APP_USR- da conta real.",
    );
  }
  if (web) {
    const publicKey = required(
      "NEXT_PUBLIC_MP_PUBLIC_KEY",
      "Card Payment Brick no navegador",
    );
    if (publicKey?.startsWith("TEST-")) {
      report.errors.push("NEXT_PUBLIC_MP_PUBLIC_KEY: chave de teste (TEST-).");
    }
    required(
      "MP_WEBHOOK_SECRET",
      "valida a assinatura do webhook de pagamento",
    );

    required("MELHOR_ENVIO_TOKEN", "cotação de frete e etiquetas");
    required(
      "MELHOR_ENVIO_USER_AGENT",
      "exigido pelo Melhor Envio: nome do app e e-mail de contato",
    );
    const shipping = value("MELHOR_ENVIO_URL")?.replace(/\/$/, "");
    if (shipping !== PRODUCTION_MELHOR_ENVIO) {
      report.errors.push(
        `MELHOR_ENVIO_URL: em produção use ${PRODUCTION_MELHOR_ENVIO} (vazia, vale o sandbox).`,
      );
    }
  } else if (value("NODE_ENV") !== "production") {
    report.errors.push(
      "NODE_ENV: o worker de produção roda com NODE_ENV=production.",
    );
  }

  if (!web) {
    const metrics = value("METRICS_TOKEN");
    if (!metrics) {
      report.warnings.push(
        "METRICS_TOKEN: vazia, o /metrics do worker fica desligado.",
      );
    } else if (metrics.length < MIN_TOKEN_LENGTH) {
      report.errors.push(
        `METRICS_TOKEN: curta demais (mínimo ${MIN_TOKEN_LENGTH} caracteres; gere com openssl rand -base64 32).`,
      );
    }
  }

  if (!value("SENTRY_DSN")) {
    report.warnings.push("SENTRY_DSN: vazia, erros do servidor só nos logs.");
  }
  if (web && !value("NEXT_PUBLIC_SENTRY_DSN")) {
    report.warnings.push(
      "NEXT_PUBLIC_SENTRY_DSN: vazia, erros do navegador não são registrados.",
    );
  }
  if (web && value("NEXT_PUBLIC_SENTRY_DSN") && !value("SENTRY_AUTH_TOKEN")) {
    report.warnings.push(
      "SENTRY_AUTH_TOKEN: vazia, o build não envia os source maps (stack do navegador minificada no Sentry).",
    );
  }
  if (
    web &&
    value("SENTRY_AUTH_TOKEN") &&
    (!value("SENTRY_ORG") || !value("SENTRY_PROJECT"))
  ) {
    report.errors.push(
      "SENTRY_ORG e SENTRY_PROJECT: obrigatórias com SENTRY_AUTH_TOKEN (destino dos source maps).",
    );
  }
  return report;
}
