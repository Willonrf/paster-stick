import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { Cents } from "@/shared/money";
import { ShippingError, ShippingUnavailableError } from "../domain/errors";
import { applyFreeShipping, type ShippingOption } from "../domain/options";
import { parcelFor } from "../domain/parcel";
import { normalizePostalCode } from "../domain/postal-code";
import {
  assertShippingSettings,
  type ShippingSettings,
} from "../domain/settings";
import type {
  RecordAuditLog,
  ShippingQuoter,
  ShippingSettingsRepository,
} from "./ports";

export interface ShippingQuote {
  postalCode: string;
  options: ShippingOption[];
  /** Quanto falta nos itens para o frete grátis (null: já tem ou não há). */
  missingForFreeCents: Cents | null;
}

export function makeShipping(deps: {
  quoter: ShippingQuoter;
  settings: ShippingSettingsRepository;
  recordAuditLog: RecordAuditLog;
}) {
  const { quoter, settings: repository, recordAuditLog } = deps;

  return {
    /** Frete para N adesivos até o CEP; itens já com desconto definem o frete grátis. */
    async quote(
      manager: EntityManager,
      input: { postalCode: string; quantity: number; itemsTotalCents: Cents },
    ): Promise<ShippingQuote> {
      const postalCode = normalizePostalCode(input.postalCode);
      if (!postalCode)
        throw new ShippingError("Informe um CEP válido, com 8 dígitos.");
      const settings = await repository.get(manager);
      if (!settings.originPostalCode) {
        throw new ShippingUnavailableError(
          "CEP de origem não configurado no /adm.",
        );
      }
      let quotes;
      try {
        quotes = await quoter.quote({
          fromPostalCode: settings.originPostalCode,
          toPostalCode: postalCode,
          parcel: parcelFor(input.quantity),
          insuranceCents: input.itemsTotalCents,
        });
      } catch (error) {
        // CEP de destino inexistente: a mensagem vai para o cliente
        if (error instanceof ShippingError) throw error;
        throw new ShippingUnavailableError("Falha ao cotar o frete.", {
          cause: error,
        });
      }
      if (quotes.length === 0) {
        throw new ShippingError("Não há entrega dos Correios para este CEP.");
      }
      return {
        postalCode,
        ...applyFreeShipping(
          quotes,
          input.itemsTotalCents,
          settings.freeShippingMinCents,
        ),
      };
    },

    settings: (manager: EntityManager) => repository.get(manager),

    async updateSettings(
      manager: EntityManager,
      actor: CurrentUser,
      next: ShippingSettings,
    ) {
      authorize(actor, ["ADMIN"]);
      assertShippingSettings(next);
      const before = await repository.get(manager);
      await repository.save(manager, next);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "shipping.configuracoes_alteradas",
        entityType: "shipping_settings",
        entityId: "1",
        before: { ...before },
        after: { ...next },
      });
    },
  };
}
