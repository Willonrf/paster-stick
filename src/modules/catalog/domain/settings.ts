import { CatalogError } from "./errors";

/** Configurações do catálogo, editáveis no /adm. */
export interface CatalogSettings {
  /** Prazo de produção em dias úteis (N9): fonte única para produto, carrinho e e-mail. */
  productionDays: number;
  /** Dias desde a publicação em que o produto leva o selo "Novo". */
  newBadgeDays: number;
  /** Quantos produtos levam o selo "Mais Vendido" (top N em 30 dias). */
  bestSellerCount: number;
}

export const DEFAULT_SETTINGS: CatalogSettings = {
  productionDays: 5,
  newBadgeDays: 30,
  bestSellerCount: 8,
};

const LIMITS: Record<keyof CatalogSettings, [number, number, string]> = {
  productionDays: [1, 60, "O prazo de produção"],
  newBadgeDays: [1, 365, "Os dias do selo Novo"],
  bestSellerCount: [1, 50, "A quantidade de Mais Vendidos"],
};

export function assertSettings(settings: CatalogSettings): void {
  for (const [key, [min, max, label]] of Object.entries(LIMITS)) {
    const value = settings[key as keyof CatalogSettings];
    if (!Number.isInteger(value) || value < min || value > max) {
      throw new CatalogError(`${label} deve ficar entre ${min} e ${max}.`);
    }
  }
}

/** Texto do prazo, igual em todas as telas e e-mails. */
export const formatLeadTime = (productionDays: number) =>
  productionDays === 1
    ? "Produção em 1 dia útil"
    : `Produção em até ${productionDays} dias úteis`;
