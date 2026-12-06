import { CatalogError } from "./errors";

export interface Category {
  id: string;
  name: string;
  slug: string;
}

export function assertCategoryName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 60) {
    throw new CatalogError(
      "O nome da categoria deve ter entre 2 e 60 caracteres.",
    );
  }
  return trimmed;
}
