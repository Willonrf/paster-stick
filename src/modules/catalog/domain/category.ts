import { CatalogError } from "./errors";

export interface Category {
  id: string;
  name: string;
  slug: string;
  /** Título (H1) da página da categoria; null = "Adesivos de <nome>". */
  heading: string | null;
  /** Introdução da página da categoria (texto para quem busca); "" = sem texto. */
  description: string;
}

export const CATEGORY_DESCRIPTION_MAX = 1000;

export function assertCategoryName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 60) {
    throw new CatalogError(
      "O nome da categoria deve ter entre 2 e 60 caracteres.",
    );
  }
  return trimmed;
}

/** Título e introdução da página da categoria, editados no /adm. */
export function assertCategoryPage(input: {
  heading: string;
  description: string;
}): Pick<Category, "heading" | "description"> {
  const heading = input.heading.trim();
  const description = input.description.trim();
  if (heading && (heading.length < 2 || heading.length > 80)) {
    throw new CatalogError("O título deve ter entre 2 e 80 caracteres.");
  }
  if (description.length > CATEGORY_DESCRIPTION_MAX) {
    throw new CatalogError(
      `A introdução deve ter até ${CATEGORY_DESCRIPTION_MAX} caracteres.`,
    );
  }
  return { heading: heading || null, description };
}

/** H1 da página da categoria. */
export const categoryHeading = (category: Pick<Category, "name" | "heading">) =>
  category.heading ?? `Adesivos de ${category.name}`;
