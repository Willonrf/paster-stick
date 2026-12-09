// Sentry no navegador só com NEXT_PUBLIC_SENTRY_DSN, carregado depois da
// página (import dinâmico): a vitrine não paga o peso do SDK no carregamento.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  void import("@sentry/nextjs").then((Sentry) =>
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV,
      tracesSampleRate: 0,
    }),
  );
}
