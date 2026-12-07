import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePricing1796595907696 implements MigrationInterface {
  name = "CreatePricing1796595907696";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "quantity_discount_tiers" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "min_quantity" integer NOT NULL, "percent_bps" integer NOT NULL, CONSTRAINT "UQ_5bdf95e3da874b6d05717f12812" UNIQUE ("min_quantity"), CONSTRAINT "CHK_tiers_min_quantity" CHECK ("min_quantity" >= 2), CONSTRAINT "CHK_tiers_percent" CHECK ("percent_bps" BETWEEN 1 AND 9000), CONSTRAINT "PK_bd4a1f776fd9538aa955fa8c673" PRIMARY KEY ("id"))`,
    );
    // Faixas iniciais do desconto progressivo (exemplo do AGENTS.md), editáveis no /adm
    await queryRunner.query(
      `INSERT INTO "quantity_discount_tiers" ("min_quantity", "percent_bps") VALUES (10, 1000), (20, 1500)`,
    );
    await queryRunner.query(
      `CREATE TABLE "coupons" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "code" text NOT NULL, "kind" text NOT NULL, "value" integer NOT NULL, "starts_at" TIMESTAMP WITH TIME ZONE, "ends_at" TIMESTAMP WITH TIME ZONE, "max_uses" integer, "max_uses_per_customer" integer, "min_subtotal_cents" integer, "combinable" boolean NOT NULL DEFAULT false, "active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_e025109230e82925843f2a14c48" UNIQUE ("code"), CONSTRAINT "CHK_coupons_kind" CHECK ("kind" IN ('PERCENTUAL', 'FIXO')), CONSTRAINT "CHK_coupons_value" CHECK ("value" > 0), CONSTRAINT "PK_d7ea8864a0150183770f3e9a8cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "coupon_redemptions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "coupon_id" uuid NOT NULL, "customer_id" text NOT NULL, "order_id" uuid NOT NULL, "redeemed_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_adb70aa4959d5b2676fa4fde836" UNIQUE ("order_id"), CONSTRAINT "PK_5086813ea980d21dbeb190ed0a7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_coupon_redemptions_customer" ON "coupon_redemptions"  ("coupon_id", "customer_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "FK_9df1b9bc48e3eea5da3762f8e56" FOREIGN KEY ("coupon_id") REFERENCES "coupons"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "coupon_redemptions" DROP CONSTRAINT "FK_9df1b9bc48e3eea5da3762f8e56"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_coupon_redemptions_customer"`,
    );
    await queryRunner.query(`DROP TABLE "coupon_redemptions"`);
    await queryRunner.query(`DROP TABLE "coupons"`);
    await queryRunner.query(`DROP TABLE "quantity_discount_tiers"`);
  }
}
