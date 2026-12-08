import { describe, expect, it } from "vitest";
import { labelerFromEnv, labelMode, lazyLabeler } from "./labeler-from-env";

const token = {
  MELHOR_ENVIO_TOKEN: "t",
  MELHOR_ENVIO_USER_AGENT: "App (a@b.c)",
};
const env = (vars: Record<string, string>) => vars as NodeJS.ProcessEnv;

describe("labelMode", () => {
  it("simula sem token ou com a tabela de frete, menos em produção", () => {
    expect(labelMode(env({}))).toBe("simulado");
    expect(labelMode(env({ ...token, SHIPPING_QUOTER: "tabela" }))).toBe(
      "simulado",
    );
    expect(labelMode(env({ VERCEL_ENV: "production" }))).toBe("bloqueado");
  });

  it("sandbox fora de produção; Melhor Envio real só no deploy de produção", () => {
    expect(labelMode(env(token))).toBe("sandbox");
    expect(
      labelMode(
        env({
          ...token,
          MELHOR_ENVIO_URL: "https://sandbox.melhorenvio.com.br/",
        }),
      ),
    ).toBe("sandbox");
    const real = { ...token, MELHOR_ENVIO_URL: "https://melhorenvio.com.br" };
    expect(labelMode(env(real))).toBe("bloqueado");
    expect(labelMode(env({ ...real, VERCEL_ENV: "production" }))).toBe(
      "producao",
    );
    expect(labelMode(env({ ...token, VERCEL_ENV: "production" }))).toBe(
      "bloqueado",
    );
  });
});

describe("labelerFromEnv", () => {
  it("escolhe o adapter pelo modo", async () => {
    expect(labelerFromEnv(env({})).provider).toBe("simulado");
    expect(labelerFromEnv(env(token)).provider).toBe("melhor_envio");
    const blocked = labelerFromEnv(
      env({ ...token, MELHOR_ENVIO_URL: "https://melhorenvio.com.br" }),
    );
    await expect(blocked.checkout("x")).rejects.toThrow("bloqueada");
  });

  it("exige o User-Agent com token", () => {
    expect(() => labelerFromEnv(env({ MELHOR_ENVIO_TOKEN: "t" }))).toThrow(
      "MELHOR_ENVIO_USER_AGENT",
    );
  });

  it("cria o adapter só no primeiro uso", async () => {
    let created = 0;
    const labeler = lazyLabeler(() => {
      created += 1;
      return labelerFromEnv(env({}));
    });
    expect(created).toBe(0);
    const { providerShipmentId } = await labeler.addToCart({} as never);
    await labeler.checkout(providerShipmentId);
    await labeler.generate(providerShipmentId);
    expect(await labeler.status(providerShipmentId)).toEqual({
      status: "gerada",
      trackingCode: "SM000000001BR",
    });
    expect(await labeler.print(providerShipmentId)).toMatch(/^https:/);
    expect(labeler.provider).toBe("simulado");
    expect(created).toBe(1);
  });
});
