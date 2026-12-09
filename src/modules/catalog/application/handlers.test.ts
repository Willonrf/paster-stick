import type { EntityManager } from "typeorm";
import { describe, expect, it, vi } from "vitest";
import type { DomainEvent } from "@/shared/events";
import { makeCatalogHandlers } from "./handlers";
import type { CatalogRepository } from "./ports";

const manager = {} as EntityManager;
const payload = {
  artworkId: "arte-1",
  artistId: "artista-1",
  title: "Lua",
  description: "",
  format: "REDONDO",
  fileKey: "artes/a/b.svg",
  variants: [{ size: "8x8", material: "VINIL_BRILHO", priceCents: 1190 }],
};
const event = (over: Partial<DomainEvent<typeof payload>> = {}) =>
  ({
    id: "e1",
    type: "arte.aprovada",
    version: 1,
    occurredAt: new Date(),
    aggregateId: "arte-1",
    payload,
    ...over,
  }) as DomainEvent<typeof payload>;

function setup(existing: boolean) {
  const repository = {
    findByArtwork: vi.fn(async () =>
      existing ? { id: "p1", slug: "lua", status: "RASCUNHO" as const } : null,
    ),
    slugTaken: vi.fn(async () => false),
    insertProduct: vi.fn(async () => "p1"),
  } as unknown as CatalogRepository;
  const recordAuditLog = vi.fn(async () => {});
  const [handler] = makeCatalogHandlers({
    repository,
    recordAuditLog,
    showcaseUrl: async (id) => `/imagens/artes/${id}`,
  });
  return { handler, repository, recordAuditLog };
}

describe("arte.aprovada → produto em rascunho", () => {
  it("cria uma vez só e audita como Sistema", async () => {
    const { handler, repository, recordAuditLog } = setup(false);
    await handler.handle(event(), manager);
    expect(repository.insertProduct).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({
        slug: "lua",
        status: "RASCUNHO",
        artistId: "artista-1",
        artworkId: "arte-1",
        // a vitrine gerada da arte vira a imagem padrão
        imageUrl: "/imagens/artes/arte-1",
      }),
    );
    expect(recordAuditLog).toHaveBeenCalledWith(
      manager,
      expect.objectContaining({ actorId: null }),
    );

    const again = setup(true);
    await again.handler.handle(event(), manager);
    expect(again.repository.insertProduct).not.toHaveBeenCalled();
  });

  it("recusa versão, formato e variante desconhecidos (dead letter)", async () => {
    const { handler } = setup(false);
    await expect(
      handler.handle(event({ version: 2 }), manager),
    ).rejects.toThrow("v2 não suportado");
    await expect(
      handler.handle(
        event({ payload: { ...payload, format: "OVAL" } }),
        manager,
      ),
    ).rejects.toThrow("Formato desconhecido");
    await expect(
      handler.handle(
        event({
          payload: {
            ...payload,
            variants: [{ size: "9x9", material: "OURO", priceCents: 1 }],
          },
        }),
        manager,
      ),
    ).rejects.toThrow("Variante desconhecida");
  });
});
