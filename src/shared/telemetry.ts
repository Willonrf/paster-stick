import { OMITTED, SENSITIVE_KEYS } from "./sensitive-keys";

/**
 * Versão e ambiente comuns ao Sentry e aos logs, e a limpeza dos eventos do
 * Sentry (sem dado pessoal). Sem dependência: roda no servidor, no worker e
 * no navegador.
 */
type Env = Record<string, string | undefined>;

/** O commit em produção: Vercel no site, Render no worker. */
export function releaseOf(env: Env): string | undefined {
  return (
    env.SENTRY_RELEASE ||
    env.VERCEL_GIT_COMMIT_SHA ||
    env.RENDER_GIT_COMMIT ||
    env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ||
    undefined
  );
}

/** `production` ou `preview` na Vercel; no worker, `SENTRY_ENVIRONMENT` ou o `NODE_ENV`. */
export function environmentOf(env: Env): string {
  return (
    env.SENTRY_ENVIRONMENT ||
    env.VERCEL_ENV ||
    env.NEXT_PUBLIC_VERCEL_ENV ||
    env.NODE_ENV ||
    "development"
  );
}

/**
 * O que o SDK do Sentry coleta (`dataCollection`, padrão do SDK: quase tudo).
 * Nada de usuário, cookie, corpo nem query string; dos cabeçalhos, só o
 * navegador. O `scrubEvent` é a segunda rede.
 */
export const SENTRY_DATA_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ["user-agent"] }, response: false },
  httpBodies: [],
  urlQueryParams: false,
};

const SENSITIVE = SENSITIVE_KEYS.map((key) => key.toLowerCase());
const isSensitive = (key: string) =>
  SENSITIVE.some((part) => key.toLowerCase().includes(part));
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;

/** Tira a query string: links de senha nova e de login levam o token nela. */
export function withoutQuery(url: string): string {
  const end = url.search(/[?#]/);
  return end === -1 ? url : url.slice(0, end);
}

function scrub(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return value.replace(EMAIL, OMITTED);
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = isSensitive(key) ? OMITTED : scrub(item, depth + 1);
  }
  return out;
}

export interface ScrubbableEvent {
  message?: string;
  user?: { id?: string | number };
  request?: {
    url?: string;
    query_string?: unknown;
    cookies?: unknown;
    headers?: Record<string, string>;
    data?: unknown;
  };
  extra?: Record<string, unknown>;
  contexts?: Record<string, unknown>;
  tags?: Record<string, unknown>;
  exception?: { values?: { value?: string }[] };
  breadcrumbs?: {
    message?: string;
    data?: Record<string, unknown>;
  }[];
}

/**
 * `beforeSend` do Sentry: o usuário fica só com o id, a requisição perde
 * cookies, corpo, query string e cabeçalhos sensíveis, e chaves sensíveis
 * (as mesmas dos logs) e e-mails somem de extra, contextos, mensagens e
 * breadcrumbs.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  if (event.user) {
    event.user = event.user.id === undefined ? {} : { id: event.user.id };
  }
  if (event.request) {
    const { request } = event;
    if (request.url) request.url = withoutQuery(request.url);
    delete request.query_string;
    delete request.cookies;
    delete request.data;
    if (request.headers) {
      request.headers = scrub(request.headers) as Record<string, string>;
    }
  }
  if (event.message) event.message = scrub(event.message) as string;
  if (event.extra) event.extra = scrub(event.extra) as Record<string, unknown>;
  if (event.contexts) {
    event.contexts = scrub(event.contexts) as Record<string, unknown>;
  }
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = scrub(exception.value) as string;
  }
  for (const crumb of event.breadcrumbs ?? []) {
    if (crumb.message) crumb.message = scrub(crumb.message) as string;
    if (crumb.data) {
      const data = scrub(crumb.data) as Record<string, unknown>;
      for (const key of ["url", "from", "to"]) {
        if (typeof data[key] === "string") data[key] = withoutQuery(data[key]);
      }
      crumb.data = data;
    }
  }
  return event;
}
