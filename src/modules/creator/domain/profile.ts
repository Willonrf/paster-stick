import { CreatorError } from "./errors";
import type { DocumentKind, PixKeyType } from "./payout";
import { PARTNERSHIP_TERMS_VERSION } from "./terms";

export type ArtistStatus = "ATIVO" | "SUSPENSO";

export interface SocialLinks {
  instagram?: string;
  tiktok?: string;
  site?: string;
}

/** Perfil do artista (dados de repasse cifrados, fora do domínio). */
export interface ArtistProfile {
  id: string;
  userId: string;
  slug: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  socialLinks: SocialLinks;
  commissionBps: number;
  documentKind: DocumentKind;
  pixKeyType: PixKeyType;
  termsVersion: string;
  termsAcceptedAt: Date;
  status: ArtistStatus;
}

/**
 * Perfil que a loja mostra (Artistas Parceiros): sem documento, chave Pix
 * nem comissão. Só artistas ATIVOS aparecem.
 */
export type PublicArtist = Pick<
  ArtistProfile,
  "userId" | "slug" | "displayName" | "bio" | "avatarUrl" | "socialLinks"
>;

/** Comissão padrão (N2): 20% do valor líquido do item, em basis points. */
export const DEFAULT_COMMISSION_BPS = 2000;

/** Comissão editada no /adm (N2): de 0% a 100%, em basis points. */
export function parseCommissionBps(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 10_000) {
    throw new CreatorError("Comissão de 0% a 100%, com até duas casas.");
  }
  return value;
}

/** Termo aceito na versão atual? Se não, o artista aceita de novo. */
export const hasCurrentTerms = (p: Pick<ArtistProfile, "termsVersion">) =>
  p.termsVersion === PARTNERSHIP_TERMS_VERSION;

export function parseDisplayName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) {
    throw new CreatorError("Nome artístico de 2 a 60 caracteres.");
  }
  return name;
}

export interface PublicProfileInput {
  displayName: string;
  bio: string;
  avatarUrl: string;
  instagram: string;
  tiktok: string;
  site: string;
}

const handle = (raw: string, label: string, max: number) => {
  const value = raw.trim().replace(/^@/, "");
  if (!value) return undefined;
  if (!new RegExp(`^[A-Za-z0-9._]{1,${max}}$`).test(value)) {
    throw new CreatorError(
      `${label}: só o nome de usuário, sem o endereço (ex.: @seu.nome).`,
    );
  }
  return value;
};

const httpsUrl = (raw: string, label: string) => {
  const value = raw.trim();
  if (!value) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new CreatorError(`${label}: endereço inválido.`);
  }
  if (url.protocol !== "https:" || value.length > 300) {
    throw new CreatorError(`${label}: use um endereço https://.`);
  }
  return url.toString();
};

/** Foto: https:// ou caminho do site, até o upload próprio (FileStorage). */
function imageUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  if (!value.startsWith("/")) return httpsUrl(value, "Foto")!;
  // "//outro-site" seria um endereço externo; ".." sairia da pasta
  if (
    value.length > 300 ||
    value.startsWith("//") ||
    value.includes("..") ||
    !/^\/[\w\-./]+$/.test(value)
  ) {
    throw new CreatorError("Foto: caminho inválido.");
  }
  return value;
}

/** Dados públicos (vão para a página do artista na loja). */
export function parsePublicProfile(input: PublicProfileInput) {
  const bio = input.bio.trim();
  if (bio.length > 1000) {
    throw new CreatorError("Bio de até 1000 caracteres.");
  }
  const links: SocialLinks = {};
  const instagram = handle(input.instagram, "Instagram", 30);
  const tiktok = handle(input.tiktok, "TikTok", 24);
  const site = httpsUrl(input.site, "Site");
  if (instagram) links.instagram = instagram;
  if (tiktok) links.tiktok = tiktok;
  if (site) links.site = site;
  return {
    displayName: parseDisplayName(input.displayName),
    bio: bio || null,
    avatarUrl: imageUrl(input.avatarUrl),
    socialLinks: links,
  };
}
