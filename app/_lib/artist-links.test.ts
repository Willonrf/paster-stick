import { describe, expect, it } from "vitest";
import { productCount, socialUrls } from "./artist-links";

describe("redes do artista na loja", () => {
  it("monta os endereços a partir do usuário guardado no perfil", () => {
    expect(
      socialUrls({
        instagram: "rui.aquarela",
        tiktok: "rui_aq",
        site: "https://rui.art.br/portfolio",
      }),
    ).toEqual([
      {
        label: "Instagram",
        handle: "@rui.aquarela",
        href: "https://www.instagram.com/rui.aquarela/",
      },
      {
        label: "TikTok",
        handle: "@rui_aq",
        href: "https://www.tiktok.com/@rui_aq",
      },
      {
        label: "Site",
        handle: "rui.art.br",
        href: "https://rui.art.br/portfolio",
      },
    ]);
    expect(socialUrls({})).toEqual([]);
  });

  it("conta os adesivos no singular e no plural", () => {
    expect(productCount(1)).toBe("1 adesivo");
    expect(productCount(3)).toBe("3 adesivos");
  });
});
