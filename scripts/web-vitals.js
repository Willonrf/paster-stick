// Coleta TTFB, FCP, LCP e CLS da página atual (API de Performance do navegador).
// Uso: evaluate_script do Chrome DevTools MCP com sourcePath apontando para este arquivo.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- chamada pelo DevTools, não pelo código
async function webVitals() {
  const nav = performance.getEntriesByType("navigation")[0];
  const fcp = performance.getEntriesByName("first-contentful-paint")[0];
  const observe = (type, pick) =>
    new Promise((resolve) => {
      new PerformanceObserver((list) =>
        resolve(pick(list.getEntries())),
      ).observe({ type, buffered: true });
      setTimeout(() => resolve(null), 500);
    });
  const lcp = await observe("largest-contentful-paint", (e) => e.at(-1));
  const cls = await observe("layout-shift", (e) =>
    e.filter((x) => !x.hadRecentInput).reduce((s, x) => s + x.value, 0),
  );
  return {
    url: location.pathname,
    ttfb: Math.round(nav.responseStart),
    fcp: fcp ? Math.round(fcp.startTime) : null,
    lcp: lcp ? Math.round(lcp.startTime) : null,
    lcpElement: lcp?.element
      ? lcp.element.tagName +
        (lcp.element.className ? "." + lcp.element.className : "")
      : null,
    cls: cls === null ? 0 : +cls.toFixed(3),
  };
}
