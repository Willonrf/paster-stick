import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPrintBatches1796831509704 implements MigrationInterface {
  name = "AddPrintBatches1796831509704";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "print_batches" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" SERIAL NOT NULL, "material" text NOT NULL, "status" text NOT NULL DEFAULT 'MONTADO', "sheets" jsonb NOT NULL, "pdf_key" text, "cut_keys" text array NOT NULL DEFAULT '{}', "files_at" TIMESTAMP WITH TIME ZONE, "created_by" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "version" integer NOT NULL DEFAULT '1', CONSTRAINT "UQ_635ef2f9041b1387716435b97fc" UNIQUE ("number"), CONSTRAINT "CHK_print_batches_status" CHECK ("status" IN ('MONTADO', 'IMPRESSO', 'LAMINADO', 'CORTADO', 'CONFERIDO')), CONSTRAINT "PK_726d29d543ef23aaa32d04c6123" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "print_jobs" ADD "batch_id" uuid`);
    await queryRunner.query(
      `CREATE INDEX "IDX_print_jobs_batch" ON "print_jobs"  ("batch_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_print_jobs_batch"`);
    await queryRunner.query(`ALTER TABLE "print_jobs" DROP COLUMN "batch_id"`);
    await queryRunner.query(`DROP TABLE "print_batches"`);
  }
}
