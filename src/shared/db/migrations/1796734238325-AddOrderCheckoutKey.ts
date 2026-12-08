import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddOrderCheckoutKey1796734238325 implements MigrationInterface {
  name = "AddOrderCheckoutKey1796734238325";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" ADD "checkout_key" uuid`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_orders_checkout_key" ON "orders"  ("customer_id", "checkout_key") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_orders_checkout_key"`);
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "checkout_key"`);
  }
}
