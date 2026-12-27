import { EntitySchema } from "typeorm";
import { FUNNEL_STEPS, type FunnelStep } from "../domain/funnel";

export interface FunnelDailyRow {
  /** AAAA-MM-DD no horário de Brasília. */
  day: string;
  step: FunnelStep;
  count: number;
}

/** Funil de compra (U1): um total por dia e etapa, sem dado pessoal. */
export const FunnelDailySchema = new EntitySchema<FunnelDailyRow>({
  name: "FunnelDaily",
  tableName: "funnel_daily",
  columns: {
    day: { type: "date", primary: true },
    step: { type: "text", primary: true },
    count: { type: "integer", default: 0 },
  },
  checks: [
    {
      name: "CHK_funnel_daily_step",
      expression: `"step" IN (${FUNNEL_STEPS.map((s) => `'${s}'`).join(", ")})`,
    },
    { name: "CHK_funnel_daily_count", expression: `"count" >= 0` },
  ],
});

export const funnelSchemas = [FunnelDailySchema];
