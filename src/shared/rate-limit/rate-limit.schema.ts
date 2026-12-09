import { EntitySchema } from "typeorm";

export interface RateLimitCounterRow {
  key: string;
  windowStartedAt: Date;
  hits: number;
}

/** Janela fixa por chave (`cupom:<ip>`…); linhas velhas são apagadas pelo worker. */
export const RateLimitCounterSchema = new EntitySchema<RateLimitCounterRow>({
  name: "RateLimitCounter",
  tableName: "rate_limit_counters",
  columns: {
    key: { type: "text", primary: true },
    windowStartedAt: { type: "timestamptz", name: "window_started_at" },
    hits: { type: "integer" },
  },
  indices: [
    { name: "IDX_rate_limit_counters_window", columns: ["windowStartedAt"] },
  ],
});
