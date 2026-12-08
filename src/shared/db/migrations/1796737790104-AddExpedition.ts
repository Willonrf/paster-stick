import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddExpedition1796737790104 implements MigrationInterface {
  name = "AddExpedition1796737790104";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "shipments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "order_number" integer NOT NULL, "provider" text NOT NULL, "provider_shipment_id" text, "service" text NOT NULL, "status" text NOT NULL DEFAULT 'NO_CARRINHO', "price_cents" integer, "label_url" text, "tracking_code" text, "locked_until" TIMESTAMP WITH TIME ZONE, "shipped_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_e86fac2a18a75dcb82bfbb23f43" UNIQUE ("order_id"), CONSTRAINT "CHK_shipments_status" CHECK ("status" IN ('NO_CARRINHO', 'PAGA', 'ETIQUETA_GERADA', 'ENVIADA')), CONSTRAINT "CHK_shipments_provider" CHECK ("provider" IN ('melhor_envio', 'simulado', 'manual')), CONSTRAINT "CHK_shipments_sent" CHECK ("status" <> 'ENVIADA' OR ("tracking_code" IS NOT NULL AND "shipped_at" IS NOT NULL)), CONSTRAINT "CHK_shipments_price" CHECK ("price_cents" IS NULL OR "price_cents" >= 0), CONSTRAINT "PK_6deda4532ac542a93eab214b564" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "shipping_settings" ADD "sender" jsonb`,
    );
    await queryRunner.query(`ALTER TABLE "orders" ADD "tracking_code" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "tracking_code"`);
    await queryRunner.query(
      `ALTER TABLE "shipping_settings" DROP COLUMN "sender"`,
    );
    await queryRunner.query(`DROP TABLE "shipments"`);
  }
}
