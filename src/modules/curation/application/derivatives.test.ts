import { describe, expect, it, vi } from "vitest";
import type { EntityManager } from "typeorm";
import type { DomainEvent } from "@/shared/events";
import { createMemoryStorage } from "@/shared/storage";
import type { Artwork } from "../domain/artwork";
import { makeArtworkDerivatives } from "./derivatives";
import type { ArtworkRepository, Submission } from "./ports";

const manager = {} as EntityManager;
const ID = "0b5c1d6e-1111-4222-8333-944455556666";

function setup(
  kind: Submission["kind"],
  status: Artwork["status"] = "ENVIADA",
  format: Artwork["format"] = "QUADRADO",
) {
  const storage = createMemoryStorage();
  storage.put("artes/u/a.png", new Uint8Array([1, 2, 3]), "image/png");
  const submission: Submission = {
    number: 1,
    key: "artes/u/a.png",
    kind,
    size: 3,
    width: 10,
    height: 10,
    framing: null,
    printKey: null,
    showcaseKey: null,
    cutKey: null,
    licenseVersion: "1",
    authorshipDeclaredAt: new Date(),
    submittedAt: new Date(),
  };
  const artwork = {
    id: ID,
    format,
    status,
    submissions: 1,
    updatedAt: new Date("2026-12-09T12:00:00Z"),
  } as Artwork;
  const repository = {
    find: vi.fn(async () => artwork),
    findSubmission: vi.fn(async () => ({ id: "s1", submission })),
    setDerivatives: vi.fn(async (_m, _id, files) => {
      submission.printKey = files.printKey;
      submission.showcaseKey = files.showcaseKey;
      submission.cutKey = files.cutKey;
    }),
    pendingDerivatives: vi.fn(async () => [
      { artworkId: ID, number: 1 },
      { artworkId: "x", number: 1 },
    ]),
  } as unknown as ArtworkRepository;
  const renderer = {
    render: vi.fn(async (input: { format: string }) => ({
      print: new Uint8Array([9]),
      showcase: new Uint8Array([8]),
      ...(input.format === "CONTORNO" && { cut: new Uint8Array([7]) }),
    })),
  };
  const derivatives = makeArtworkDerivatives({
    repository,
    storage: () => storage,
    renderer,
    read: async () => manager,
    write: async (run) => run(manager),
  });
  const event = {
    type: "arte.enviada",
    version: 1,
    payload: { artworkId: ID, submission: 1 },
  } as DomainEvent<never>;
  return { derivatives, storage, repository, renderer, event, artwork };
}

describe("derivados da arte", () => {
  it("gera impressão e vitrine no envio, uma vez só", async () => {
    const { derivatives, storage, renderer, event } = setup("PNG");
    const [handler] = derivatives.handlers();
    await handler.handle(event, manager);
    await handler.handle(event, manager); // reentrega
    expect(renderer.render).toHaveBeenCalledTimes(1);
    expect(storage.files.get("derivados/s1/impressao.png")?.contentType).toBe(
      "image/png",
    );
    expect(storage.files.get("derivados/s1/vitrine.webp")?.bytes).toEqual(
      new Uint8Array([8]),
    );
    await expect(
      handler.handle({ ...event, version: 2 }, manager),
    ).rejects.toThrow("v2 não suportado");
  });

  it("PDF imprime o próprio arquivo e fica sem vitrine", async () => {
    const { derivatives, repository, renderer, event } = setup("PDF");
    await derivatives.handlers()[0].handle(event, manager);
    expect(renderer.render).not.toHaveBeenCalled();
    expect(repository.setDerivatives).toHaveBeenCalledWith(
      manager,
      "s1",
      expect.objectContaining({ printKey: "artes/u/a.png", showcaseKey: null }),
    );
  });

  it("vitrine pública só da arte aprovada ou publicada, com a imagem gerada", async () => {
    const { derivatives, event, artwork } = setup("PNG");
    expect(await derivatives.showcaseUrl(ID)).toBeNull();
    await derivatives.handlers()[0].handle(event, manager);
    expect(await derivatives.showcaseUrl(ID)).toBe(`/imagens/artes/${ID}`);
    expect(await derivatives.showcase(ID)).toBeNull(); // ainda ENVIADA
    artwork.status = "PUBLICADA";
    expect((await derivatives.showcase(ID))?.bytes).toEqual(
      new Uint8Array([8]),
    );
    expect(await derivatives.showcase("nao-e-uuid")).toBeNull();
  });

  it("script das artes antigas segue quando uma falha", async () => {
    const { derivatives, repository } = setup("PNG");
    vi.mocked(repository.find).mockImplementation(async (_m, id) =>
      id === ID ? ({ id, format: "QUADRADO" } as Artwork) : null,
    );
    const log = vi.fn();
    expect(await derivatives.backfill(log)).toEqual({ pending: 2, done: 1 });
    expect(log).toHaveBeenCalledWith(expect.stringContaining("Arte x"));
  });

  it("contorno guarda também o arquivo de corte", async () => {
    const { derivatives, storage, repository, event } = setup(
      "PNG",
      "ENVIADA",
      "CONTORNO",
    );
    await derivatives.handlers()[0].handle(event, manager);
    expect(storage.files.get("derivados/s1/corte.svg")?.contentType).toBe(
      "image/svg+xml",
    );
    expect(repository.setDerivatives).toHaveBeenCalledWith(
      manager,
      "s1",
      expect.objectContaining({ cutKey: "derivados/s1/corte.svg" }),
    );
  });

  it("arquivos de impressão para a produção: só arte aprovada com arquivo", async () => {
    const { derivatives, event, artwork } = setup("PNG", "ENVIADA", "CONTORNO");
    await derivatives.handlers()[0].handle(event, manager);
    expect((await derivatives.printFiles([ID])).size).toBe(0); // em curadoria
    artwork.status = "PUBLICADA";
    const files = await derivatives.printFiles([ID, ID]);
    expect(files.get(ID)).toEqual({
      kind: "PNG",
      key: "derivados/s1/impressao.png",
      cutKey: "derivados/s1/corte.svg",
    });
  });
});
