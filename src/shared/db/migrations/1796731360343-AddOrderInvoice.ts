import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddOrderInvoice1796731360343 implements MigrationInterface {
  name = "AddOrderInvoice1796731360343";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" ADD "invoice_number" text`);
    await queryRunner.query(`ALTER TABLE "orders" ADD "invoice_key" text`);
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "UQ_0fdb946ff39e0891380e81577a0" UNIQUE ("invoice_key")`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "invoiced_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_status" ON "orders"  ("status", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "CHK_orders_invoice" CHECK (("invoice_number" IS NULL) = ("invoice_key" IS NULL) AND ("invoice_key" IS NULL) = ("invoiced_at" IS NULL))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "CHK_orders_invoice"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_orders_status"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "invoiced_at"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "UQ_0fdb946ff39e0891380e81577a0"`,
    );
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "invoice_key"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN "invoice_number"`,
    );
  }
}
