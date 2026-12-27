import { MigrationInterface, QueryRunner } from "typeorm";

/** Funil de compra (U1): total por dia e etapa, sem dado pessoal. */

export class CreateFunnel1798383911893 implements MigrationInterface {
  name = "CreateFunnel1798383911893";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "funnel_daily" ("day" date NOT NULL, "step" text NOT NULL, "count" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_funnel_daily_step" CHECK ("step" IN ('produto_visto', 'item_adicionado', 'checkout_aberto', 'pedido_criado', 'pagamento_gerado', 'pago')), CONSTRAINT "CHK_funnel_daily_count" CHECK ("count" >= 0), CONSTRAINT "PK_f6d32318c2004198618b1700d6d" PRIMARY KEY ("day", "step"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "funnel_daily"`);
  }
}
