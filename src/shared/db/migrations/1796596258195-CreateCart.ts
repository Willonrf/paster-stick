import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCart1796596258195 implements MigrationInterface {
  name = "CreateCart1796596258195";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "carts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "customer_id" text, "coupon_code" text, "postal_code" text, "shipping_service" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_5a9dade7a4baafc128f8e0d8041" UNIQUE ("customer_id"), CONSTRAINT "PK_b5f695a59f5ebb50af3c8160816" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_carts_updated_at" ON "carts"  ("updated_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "cart_items" ("cart_id" uuid NOT NULL, "sku" text NOT NULL, "quantity" integer NOT NULL, "position" smallint NOT NULL, CONSTRAINT "CHK_cart_items_quantity" CHECK ("quantity" BETWEEN 1 AND 999), CONSTRAINT "PK_c29c51ba5701c45f90ba09d8582" PRIMARY KEY ("cart_id", "sku"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "cart_items" ADD CONSTRAINT "FK_6385a745d9e12a89b859bb25623" FOREIGN KEY ("cart_id") REFERENCES "carts"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cart_items" DROP CONSTRAINT "FK_6385a745d9e12a89b859bb25623"`,
    );
    await queryRunner.query(`DROP TABLE "cart_items"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_carts_updated_at"`);
    await queryRunner.query(`DROP TABLE "carts"`);
  }
}
