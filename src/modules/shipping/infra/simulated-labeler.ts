import { randomUUID } from "node:crypto";
import type { RemoteLabelStatus, ShippingLabeler } from "../application/ports";

/**
 * Etiquetas simuladas (desenvolvimento e E2E): o mesmo ciclo do Melhor Envio
 * em memória do processo, sem gastar saldo. Preço fixo de R$ 12,34.
 */
export function createSimulatedLabeler(): ShippingLabeler {
  const labels = new Map<
    string,
    { status: RemoteLabelStatus; tracking: string }
  >();
  const get = (id: string) => {
    const label = labels.get(id);
    if (!label) throw new Error(`Etiqueta simulada ${id} não existe`);
    return label;
  };
  return {
    provider: "simulado",
    async addToCart() {
      const id = randomUUID();
      const tracking = `SM${String(labels.size + 1).padStart(9, "0")}BR`;
      labels.set(id, { status: "no_carrinho", tracking });
      return { providerShipmentId: id, priceCents: 1234 };
    },
    async status(id) {
      const label = get(id);
      return {
        status: label.status,
        trackingCode: label.status === "gerada" ? label.tracking : null,
      };
    },
    async checkout(id) {
      get(id).status = "paga";
    },
    async generate(id) {
      get(id).status = "gerada";
    },
    async print(id) {
      get(id);
      return `https://sandbox.melhorenvio.com.br/imprimir/simulada-${id.slice(0, 8)}`;
    },
  };
}
