import type { SalesRanking } from "../application/ports";

/**
 * Ainda não há pedidos (o módulo ordering chega na Sprint 4): ninguém leva o
 * selo "Mais Vendido". Troque por um adapter que leia a API pública de ordering.
 */
export const noSalesYet: SalesRanking = {
  async topProductIds() {
    return [];
  },
};
