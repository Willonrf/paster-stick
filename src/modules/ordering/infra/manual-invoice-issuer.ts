import { parseInvoice } from "../domain/invoice";
import type { InvoiceIssuer } from "../application/ports";

/**
 * Adapter manual da porta InvoiceIssuer (T8): a NF-e é emitida fora do sistema
 * e a equipe digita número e chave, conferidos aqui. A emissão automática
 * troca só este adapter.
 */
export const manualInvoiceIssuer: InvoiceIssuer = {
  issue: async (_order, manual, at) => parseInvoice(manual, at),
};
