// Sentry no navegador só com NEXT_PUBLIC_SENTRY_DSN, carregado depois da
// página (import dinâmico): a vitrine não paga o peso do SDK no carregamento.
// Versão = commit da Vercel; eventos sem dado pessoal (scrubEvent).
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  void Promise.all([
    import("@sentry/nextjs"),
    import("./src/shared/telemetry"),
  ]).then(([Sentry, { SENTRY_DATA_COLLECTION, scrubEvent }]) =>
    Sentry.init({
      dsn,
      environment: process.env.NEXT_PUBLIC_VERCEL_ENV,
      release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
      dataCollection: SENTRY_DATA_COLLECTION,
      tracesSampleRate: 0,
      beforeSend: (event) => scrubEvent(event),
    }),
  );
}
