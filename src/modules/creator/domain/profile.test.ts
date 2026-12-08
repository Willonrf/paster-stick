import { describe, expect, it } from "vitest";
import {
  hasCurrentTerms,
  parseDisplayName,
  parsePublicProfile,
} from "./profile";
import { PARTNERSHIP_TERMS_VERSION } from "./terms";

const base = {
  displayName: "Ana  Traço",
  bio: "",
  avatarUrl: "",
  instagram: "",
  tiktok: "",
  site: "",
};

describe("perfil público", () => {
  it("normaliza nome, bio vazia e links", () => {
    expect(
      parsePublicProfile({
        ...base,
        bio: "  Desenho gatos.  ",
        avatarUrl: "https://exemplo.com/ana.png",
        instagram: "@ana.traco",
        tiktok: "ana_traco",
        site: "https://ana.art",
      }),
    ).toEqual({
      displayName: "Ana Traço",
      bio: "Desenho gatos.",
      avatarUrl: "https://exemplo.com/ana.png",
      socialLinks: {
        instagram: "ana.traco",
        tiktok: "ana_traco",
        site: "https://ana.art/",
      },
    });
    expect(parsePublicProfile(base)).toMatchObject({
      bio: null,
      avatarUrl: null,
      socialLinks: {},
    });
    expect(
      parsePublicProfile({ ...base, avatarUrl: "/artistas/ana.png" }).avatarUrl,
    ).toBe("/artistas/ana.png");
  });

  it("recusa links e fotos fora do padrão", () => {
    const bad = (patch: Partial<typeof base>) => () =>
      parsePublicProfile({ ...base, ...patch });
    expect(bad({ instagram: "https://instagram.com/ana" })).toThrow(
      "Instagram",
    );
    expect(bad({ site: "http://ana.art" })).toThrow("https://");
    expect(bad({ site: "javascript:alert(1)" })).toThrow("https://");
    expect(bad({ site: "não é endereço" })).toThrow("endereço inválido");
    expect(bad({ avatarUrl: "//outro.site/a.png" })).toThrow("caminho");
    expect(bad({ avatarUrl: "/../segredo" })).toThrow("caminho");
    expect(bad({ bio: "x".repeat(1001) })).toThrow("1000");
  });

  it("nome artístico de 2 a 60 caracteres", () => {
    expect(() => parseDisplayName(" a ")).toThrow("2 a 60");
    expect(() => parseDisplayName("a".repeat(61))).toThrow("2 a 60");
  });

  it("o termo precisa estar na versão atual", () => {
    expect(hasCurrentTerms({ termsVersion: PARTNERSHIP_TERMS_VERSION })).toBe(
      true,
    );
    expect(hasCurrentTerms({ termsVersion: "2020-01" })).toBe(false);
  });
});
