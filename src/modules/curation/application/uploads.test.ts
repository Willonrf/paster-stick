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
    expect(await uploads.inspect(artist, png)).toEqual({
      key: png,
      kind: "PNG",
      size: 2000,
      width: 1465,
      height: 1465,
    });
    const pdf = await upload(pdfFile(), "application/pdf");
    expect(await uploads.inspect(artist, pdf)).toMatchObject({
      kind: "PDF",
      width: null,
    });
    const svg = await upload(svgFile('viewBox="0 0 124 124"'), "image/svg+xml");
    expect((await uploads.inspect(artist, svg)).kind).toBe("SVG");
  });

  it("recusa e apaga arquivo de outro tipo ou com resolução baixa", async () => {
    const fake = await upload(pdfFile(), "image/png");
    await expect(uploads.inspect(artist, fake)).rejects.toThrow(
      "O arquivo é PDF, mas foi enviado como PNG",
    );
    expect(await storage.head(fake)).toBeNull();

    const small = await upload(pngHeader(800, 600), "image/png");
    await expect(uploads.inspect(artist, small)).rejects.toThrow(
      "Resolução baixa: 800 × 600 px",
    );
    expect(await storage.head(small)).toBeNull();
  });

  it("não confirma arquivo de outra pessoa nem envio que não terminou", async () => {
    await expect(
      uploads.inspect(artist, `artes/${randomUUID()}/${randomUUID()}.png`),
    ).rejects.toThrow("Arquivo não encontrado");
    await expect(
      uploads.inspect(artist, `artes/${artist.id}/../x.png`),
    ).rejects.toThrow("Arquivo não encontrado");
    await expect(
      uploads.inspect(artist, `artes/${artist.id}/${randomUUID()}.png`),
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
