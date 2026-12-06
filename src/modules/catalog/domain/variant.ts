import { assertCents, type Cents } from "@/shared/money";
import { CatalogError } from "./errors";

/** Tamanhos do catálogo inicial (N6). */
export const SIZES = ["5x5", "8x8", "12x12"] as const;
export type Size = (typeof SIZES)[number];

/** Materiais do catálogo inicial (N6). */
export const MATERIALS = [
  "VINIL_FOSCO",
  "VINIL_BRILHO",
  "HOLOGRAFICO",
] as const;
export type Material = (typeof MATERIALS)[number];

export const SIZE_LABELS: Record<Size, string> = {
  "5x5": "5 × 5 cm",
  "8x8": "8 × 8 cm",
  "12x12": "12 × 12 cm",
};

export const MATERIAL_LABELS: Record<Material, string> = {
  VINIL_FOSCO: "Vinil fosco",
  VINIL_BRILHO: "Vinil brilho",
  HOLOGRAFICO: "Holográfico",
};

const MATERIAL_CODES: Record<Material, string> = {
  VINIL_FOSCO: "VF",
  VINIL_BRILHO: "VB",
  HOLOGRAFICO: "HO",
};

/** Teto de sanidade para o preço de um adesivo: R$ 1.000,00. */
export const MAX_PRICE_CENTS: Cents = 100_000;

export const isSize = (value: unknown): value is Size =>
  SIZES.includes(value as Size);
export const isMaterial = (value: unknown): value is Material =>
  MATERIALS.includes(value as Material);

/** Variante = tamanho × material, com SKU e preço próprios. */
export interface Variant {
  size: Size;
  material: Material;
  sku: string;
  priceCents: Cents;
  active: boolean;
}

export type VariantInput = Omit<Variant, "sku">;

/** SKU estável derivado do slug do produto: PS-<SLUG>-<TAMANHO>-<MATERIAL>. */
export const skuFor = (productSlug: string, size: Size, material: Material) =>
  `PS-${productSlug.toUpperCase()}-${size}-${MATERIAL_CODES[material]}`;

export function assertVariants(variants: readonly VariantInput[]): void {
  const seen = new Set<string>();
  for (const variant of variants) {
    if (!isSize(variant.size) || !isMaterial(variant.material)) {
      throw new CatalogError("Tamanho ou material inválido.");
    }
    const key = `${variant.size}|${variant.material}`;
    if (seen.has(key)) {
      throw new CatalogError(
        `Variante repetida: ${SIZE_LABELS[variant.size]} em ${MATERIAL_LABELS[variant.material]}.`,
      );
    }
    seen.add(key);
    assertCents(variant.priceCents);
    if (variant.priceCents <= 0 || variant.priceCents > MAX_PRICE_CENTS) {
      throw new CatalogError(
        "O preço de cada variante deve ficar entre R$ 0,01 e R$ 1.000,00.",
      );
    }
  }
}

/** Menor preço entre as variantes ativas, ou null se nenhuma está à venda. */
export function priceFrom(variants: readonly Variant[]): Cents | null {
  const prices = variants.filter((v) => v.active).map((v) => v.priceCents);
  return prices.length ? Math.min(...prices) : null;
}

/** Ordena as variantes por tamanho e depois por material, na ordem do catálogo. */
export const sortVariants = <T extends Pick<Variant, "size" | "material">>(
  variants: readonly T[],
): T[] =>
  [...variants].sort(
    (a, b) =>
      SIZES.indexOf(a.size) - SIZES.indexOf(b.size) ||
      MATERIALS.indexOf(a.material) - MATERIALS.indexOf(b.material),
  );
