import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateProduction1796734538939 implements MigrationInterface {
  name = "CreateProduction1796734538939";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "print_jobs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "order_number" integer NOT NULL, "position" smallint NOT NULL, "sku" text NOT NULL, "product_name" text NOT NULL, "size" text NOT NULL, "material" text NOT NULL, "quantity" integer NOT NULL, "stage" text NOT NULL DEFAULT 'NA_FILA', "failure_count" integer NOT NULL DEFAULT '0', "last_failure_reason" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "completed_at" TIMESTAMP WITH TIME ZONE, "version" integer NOT NULL DEFAULT '1', CONSTRAINT "UQ_print_jobs_order_item" UNIQUE ("order_id", "position"), CONSTRAINT "CHK_print_jobs_stage" CHECK ("stage" IN ('NA_FILA', 'IMPRIMINDO', 'CORTE_E_ACABAMENTO', 'CONFERENCIA', 'CONCLUIDO')), CONSTRAINT "CHK_print_jobs_values" CHECK ("quantity" >= 1 AND "failure_count" >= 0), CONSTRAINT "PK_a581cb9acbf52d919f86445434e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_print_jobs_board" ON "print_jobs"  ("stage", "material", "size") `,
    );
    await queryRunner.query(
      `CREATE TABLE "print_job_history" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "print_job_id" uuid NOT NULL, "from_stage" text, "to_stage" text NOT NULL, "actor_id" text, "reason" text, "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_0d30b2eb7ba84867d59f15791eb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_print_job_history_job" ON "print_job_history"  ("print_job_id", "at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "print_job_history" ADD CONSTRAINT "FK_967f9e89299c51bfe1d348ed179" FOREIGN KEY ("print_job_id") REFERENCES "print_jobs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "print_job_history" DROP CONSTRAINT "FK_967f9e89299c51bfe1d348ed179"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_print_job_history_job"`);
    await queryRunner.query(`DROP TABLE "print_job_history"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_print_jobs_board"`);
    await queryRunner.query(`DROP TABLE "print_jobs"`);
  }
}
