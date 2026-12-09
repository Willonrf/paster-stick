import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import { createMemoryStorage } from "@/shared/storage";
import { pdfFile, pngHeader, svgFile } from "../../../../tests/support/files";
import { makeArtworkUploads } from "./uploads";

const artist: CurrentUser = {
  id: randomUUID(),
  email: "a@exemplo.com",
  name: "Artista",
  roles: ["CLIENTE", "ARTISTA"],
  twoFactorEnabled: false,
};

let storage: ReturnType<typeof createMemoryStorage>;
let ready: boolean;
let uploads: ReturnType<typeof makeArtworkUploads>;

beforeEach(() => {
  storage = createMemoryStorage();
  ready = true;
  uploads = makeArtworkUploads({
    storage: () => storage,
    canSubmit: async () => ready,
  });
});

/** Pede a URL e "envia" os bytes como o navegador faria. */
async function upload(bytes: Uint8Array, contentType: string) {
  const target = await uploads.request(artist, {
    contentType,
    size: bytes.length,
  });
  storage.put(target.key, bytes, contentType);
  return target.key;
}

describe("upload da arte", () => {
  it("dá uma URL de PUT na pasta do artista, com o tipo assinado", async () => {
    const target = await uploads.request(artist, {
      contentType: "image/png",
      size: 2048,
    });
    expect(target.key).toMatch(
      new RegExp(`^artes/${artist.id}/[0-9a-f-]{36}\\.png$`),
    );
    expect(target).toMatchObject({
      method: "PUT",
      headers: { "Content-Type": "image/png" },
    });
  });

  it("aceita PNG com resolução, PDF e SVG conferidos pelo conteúdo", async () => {
    const png = await upload(pngHeader(1465, 1465, 2000), "image/png");
    expect(await uploads.inspect(artist, png, "QUADRADO")).toEqual({
      key: png,
      kind: "PNG",
      size: 2000,
      width: 1465,
      height: 1465,
      framing: null,
    });
    const pdf = await upload(pdfFile("[0 0 351.5 351.5]"), "application/pdf");
    expect(await uploads.inspect(artist, pdf, "QUADRADO")).toMatchObject({
      kind: "PDF",
      width: null,
    });
    const svg = await upload(svgFile('viewBox="0 0 124 124"'), "image/svg+xml");
    expect((await uploads.inspect(artist, svg, "QUADRADO")).kind).toBe("SVG");
  });

  it("recusa e apaga arquivo de outro tipo ou com resolução baixa", async () => {
    const fake = await upload(pdfFile(), "image/png");
    await expect(uploads.inspect(artist, fake, "QUADRADO")).rejects.toThrow(
      "O arquivo é PDF, mas foi enviado como PNG",
    );
    expect(await storage.head(fake)).toBeNull();

    const small = await upload(pngHeader(800, 800), "image/png");
    await expect(uploads.inspect(artist, small, "QUADRADO")).rejects.toThrow(
      "Resolução baixa: 800 × 800 px",
    );
    expect(await storage.head(small)).toBeNull();

    const wide = await upload(
      svgFile('viewBox="0 0 400 300"'),
      "image/svg+xml",
    );
    await expect(uploads.inspect(artist, wide, "QUADRADO")).rejects.toThrow(
      "proporção do formato Quadrado",
    );
    expect(await storage.head(wide)).toBeNull();
  });

  it("com o enquadramento do editor, aceita foto fora da proporção e guarda o recorte", async () => {
    const photo = await upload(pngHeader(3000, 2000), "image/png");
    const framing = {
      x: 500,
      y: 0,
      width: 2000,
      height: 2000,
      rotation: 0 as const,
    };
    expect(
      await uploads.inspect(artist, photo, "QUADRADO", framing),
    ).toMatchObject({ width: 3000, height: 2000, framing });
    // o mesmo arquivo sem recorte continua fora da proporção
    const other = await upload(pngHeader(3000, 2000), "image/png");
    await expect(uploads.inspect(artist, other, "QUADRADO")).rejects.toThrow(
      "proporção do formato Quadrado",
    );
  });

  it("não confirma arquivo de outra pessoa nem envio que não terminou", async () => {
    await expect(
      uploads.inspect(
        artist,
        `artes/${randomUUID()}/${randomUUID()}.png`,
        "QUADRADO",
      ),
    ).rejects.toThrow("Arquivo não encontrado");
    await expect(
      uploads.inspect(artist, `artes/${artist.id}/../x.png`, "QUADRADO"),
    ).rejects.toThrow("Arquivo não encontrado");
    await expect(
      uploads.inspect(
        artist,
        `artes/${artist.id}/${randomUUID()}.png`,
        "QUADRADO",
      ),
    ).rejects.toThrow("não terminou");
  });

  it("recusa tipo e tamanho antes de assinar", async () => {
    await expect(
      uploads.request(artist, { contentType: "image/jpeg", size: 10 }),
    ).rejects.toThrow("PNG, PDF ou SVG");
    await expect(
      uploads.request(artist, {
        contentType: "image/png",
        size: 51 * 1024 * 1024,
      }),
    ).rejects.toThrow("o limite é 50 MB");
  });

  it("exige o papel ARTISTA e o cadastro completo", async () => {
    await expect(
      uploads.request(
        { ...artist, roles: ["CLIENTE"] },
        { contentType: "image/png", size: 10 },
      ),
    ).rejects.toThrow("Acesso negado");
    ready = false;
    await expect(
      uploads.request(artist, { contentType: "image/png", size: 10 }),
    ).rejects.toThrow("Complete o cadastro");
  });
});

describe("upload da arte da casa", () => {
  const admin: CurrentUser = {
    id: randomUUID(),
    email: "adm@exemplo.com",
    name: "Admin",
    roles: ["ADMIN"],
    twoFactorEnabled: true,
  };

  it("só ADMIN, na pasta casa/, com a mesma conferência", async () => {
    await expect(
      uploads.requestHouse(artist, { contentType: "image/png", size: 10 }),
    ).rejects.toThrow();
    const bytes = pngHeader(1465, 1465, 4096);
    const target = await uploads.requestHouse(admin, {
      contentType: "image/png",
      size: bytes.length,
    });
    expect(target.key).toMatch(/^casa\/[0-9a-f-]{36}\.png$/);
    storage.put(target.key, bytes, "image/png");
    expect(
      await uploads.inspectHouse(admin, target.key, "QUADRADO"),
    ).toMatchObject({ kind: "PNG", width: 1465 });
    // Arquivo do artista não serve como arte da casa, nem o contrário
    const own = await upload(bytes, "image/png");
    await expect(uploads.inspectHouse(admin, own, "QUADRADO")).rejects.toThrow(
      "Arquivo não encontrado",
    );
    await expect(
      uploads.inspect(artist, target.key, "QUADRADO"),
    ).rejects.toThrow("Arquivo não encontrado");
  });
});
