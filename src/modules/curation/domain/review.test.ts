import { describe, expect, it } from "vitest";
import {
  REVIEW_CHECKLIST,
  isRejectionReason,
  parseApproval,
  rejectionComment,
} from "./review";

const all = REVIEW_CHECKLIST.map((i) => i.id);
const variant = { size: "8x8", material: "VINIL_BRILHO", priceCents: 1190 };

describe("aprovação da curadoria", () => {
  it("exige o checklist inteiro e ao menos uma variante com preço", () => {
    expect(parseApproval({ checklist: all, variants: [variant] })).toEqual({
      checklist: all,
      variants: [variant],
    });
    expect(() =>
      parseApproval({ checklist: all.slice(1), variants: [variant] }),
    ).toThrow('falta "Arquivo pronto para impressão');
    expect(() => parseApproval({ checklist: all, variants: [] })).toThrow(
      "ao menos uma variante",
    );
  });

  it("preço em centavos dentro do limite e sem variante repetida", () => {
    for (const priceCents of [0, 1.5, 1_000_000]) {
      expect(() =>
        parseApproval({
          checklist: all,
          variants: [{ ...variant, priceCents }],
        }),
      ).toThrow("Use preços");
    }
    expect(() =>
      parseApproval({ checklist: all, variants: [variant, { ...variant }] }),
    ).toThrow("Variante repetida");
  });

  it("rejeição com motivo conhecido e explicação", () => {
    expect(isRejectionReason("PLAGIO")).toBe(true);
    expect(isRejectionReason("toString")).toBe(false);
    expect(rejectionComment("SUSPEITA_IA", " Traço com artefatos. ")).toBe(
      "Suspeita de geração por IA. Traço com artefatos.",
    );
  });
});
