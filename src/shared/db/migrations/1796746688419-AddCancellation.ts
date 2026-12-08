import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddCancellation1796746688419 implements MigrationInterface {
  name = "AddCancellation1796746688419";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "coupon_redemptions" ADD "released_at" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" ADD "canceled_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "print_jobs" DROP COLUMN "canceled_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "coupon_redemptions" DROP COLUMN "released_at"`,
    );
  }
}
