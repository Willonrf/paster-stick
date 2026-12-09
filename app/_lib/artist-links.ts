import type { PublicArtist } from "@/modules/creator";

/** Endereços das redes do artista (perfil guarda só o usuário). */
export function socialUrls(links: PublicArtist["socialLinks"]) {
  return [
    links.instagram && {
      label: "Instagram",
      handle: `@${links.instagram}`,
      href: `https://www.instagram.com/${links.instagram}/`,
    },
    links.tiktok && {
      label: "TikTok",
      handle: `@${links.tiktok}`,
      href: `https://www.tiktok.com/@${links.tiktok}`,
    },
    links.site && {
      label: "Site",
      handle: new URL(links.site).hostname,
      href: links.site,
    },
  ].filter((l): l is { label: string; handle: string; href: string } =>
    Boolean(l),
  );
}

export const productCount = (n: number) =>
  n === 1 ? "1 adesivo" : `${n} adesivos`;
