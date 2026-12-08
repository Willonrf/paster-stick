import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ARTWORK_STATUSES,
  assertSubmissionTerms,
  canTransition,
  nextStatuses,
  parseArtworkDetails,
  transition,
  type Artwork,
  type ArtworkActor,
} from "./artwork";
import { ARTWORK_LICENSE_VERSION } from "./license";

const at = new Date("2026-12-08T12:00:00Z");
const artwork = (over: Partial<Artwork> = {}): Artwork => ({
  id: "arte-1",
  artistId: "artista-1",
  title: "Cacto",
  description: "",
  format: "QUADRADO",
  status: "RASCUNHO",
  submissions: 1,
  submittedAt: null,
  approval: null,
  createdAt: at,
  updatedAt: at,
  version: 1,
  ...over,
});

describe("máquina de estados da curadoria", () => {
  it("segue o caminho feliz com o ator certo em cada passo", () => {
    const steps: [Artwork["status"], ArtworkActor][] = [
      ["ENVIADA", "ARTISTA"],
      ["EM_REVISAO", "CURADORIA"],
      ["APROVADA", "CURADORIA"],
      ["PUBLICADA", "SISTEMA"],
      ["DESPUBLICADA", "SISTEMA"],
      ["PUBLICADA", "SISTEMA"],
    ];
    let current = artwork();
    for (const [to, actor] of steps) {
      const result = transition(current, to, { actor, actorId: "x", at });
      expect(result.change).toMatchObject({ from: current.status, to });
      current = result.artwork;
    }
    expect(current.status).toBe("PUBLICADA");
  });

  it("ajustes: com motivo; o artista reenvia direto para a revisão", () => {
    const review = artwork({ status: "EM_REVISAO" });
    expect(() =>
      transition(review, "AJUSTES_SOLICITADOS", {
        actor: "CURADORIA",
        actorId: "adm",
        comment: " ",
        at,
      }),
    ).toThrow("Explique o motivo");
    const { artwork: asked, change } = transition(
      review,
      "AJUSTES_SOLICITADOS",
      { actor: "CURADORIA", actorId: "adm", comment: " Aumente a borda ", at },
    );
    expect(change.comment).toBe("Aumente a borda");
    expect(nextStatuses(asked.status, "ARTISTA")).toEqual(["EM_REVISAO"]);
    expect(nextStatuses(asked.status, "CURADORIA")).toEqual(["REJEITADA"]);
    expect(() =>
      transition(asked, "REJEITADA", {
        actor: "CURADORIA",
        actorId: "adm",
        comment: "x".repeat(1001),
        at,
      }),
    ).toThrow("1.000 caracteres");
  });

  it("ninguém faz a transição de outro ator nem sai de REJEITADA", () => {
    expect(canTransition("ENVIADA", "EM_REVISAO", "ARTISTA")).toBe(false);
    expect(canTransition("EM_REVISAO", "APROVADA", "ARTISTA")).toBe(false);
    expect(canTransition("APROVADA", "PUBLICADA", "CURADORIA")).toBe(false);
    expect(() =>
      transition(artwork({ status: "ENVIADA" }), "APROVADA", {
        actor: "CURADORIA",
        actorId: "adm",
        at,
      }),
    ).toThrow("A arte está enviada e não pode ir para aprovada.");
    fc.assert(
      fc.property(
        fc.constantFrom(...ARTWORK_STATUSES),
        fc.constantFrom<ArtworkActor>("ARTISTA", "CURADORIA", "SISTEMA"),
        (to, actor) =>
          !canTransition("REJEITADA", to, actor) &&
          !canTransition(to, "RASCUNHO", actor),
      ),
    );
  });
});

describe("dados e termos do envio", () => {
  it("título, descrição e formato", () => {
    expect(
      parseArtworkDetails({
        title: "  Cacto   zen ",
        description: " Planta ",
        format: "REDONDO",
      }),
    ).toEqual({ title: "Cacto zen", description: "Planta", format: "REDONDO" });
    expect(() =>
      parseArtworkDetails({ title: "A", description: "", format: "REDONDO" }),
    ).toThrow("título");
    expect(() =>
      parseArtworkDetails({
        title: "Cacto",
        description: "x".repeat(1001),
        format: "REDONDO",
      }),
    ).toThrow("descrição");
    expect(() =>
      parseArtworkDetails({ title: "Cacto", description: "", format: "OVAL" }),
    ).toThrow("formato");
  });

  it("autoria humana declarada e licença na versão atual", () => {
    expect(() =>
      assertSubmissionTerms({
        authorshipDeclared: true,
        licenseVersion: ARTWORK_LICENSE_VERSION,
      }),
    ).not.toThrow();
    expect(() =>
      assertSubmissionTerms({
        authorshipDeclared: false,
        licenseVersion: ARTWORK_LICENSE_VERSION,
      }),
    ).toThrow("autoria humana");
    expect(() =>
      assertSubmissionTerms({
        authorshipDeclared: true,
        licenseVersion: "2020-01",
      }),
    ).toThrow("licença foi atualizada");
  });
});
