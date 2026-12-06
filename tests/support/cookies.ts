/** Pote de cookies mínimo para simular o navegador nas chamadas ao Better Auth. */
export function cookieJar() {
  const jar = new Map<string, string>();
  return {
    store(headers: Headers | undefined | null) {
      for (const line of headers?.getSetCookie() ?? []) {
        const [pair, ...attributes] = line.split(";");
        const index = pair.indexOf("=");
        const name = pair.slice(0, index).trim();
        const value = pair.slice(index + 1).trim();
        const expired = attributes.some((a) => /max-age=0\b/i.test(a.trim()));
        if (expired || value === "") jar.delete(name);
        else jar.set(name, value);
      }
    },
    headers(): Headers {
      return new Headers({
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
      });
    },
  };
}
