import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateRateLimitCounters1796792909035 implements MigrationInterface {
  name = "CreateRateLimitCounters1796792909035";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "rate_limit_counters" ("key" text NOT NULL, "window_started_at" TIMESTAMP WITH TIME ZONE NOT NULL, "hits" integer NOT NULL, CONSTRAINT "PK_ad665f1998311a7bd0e8265365d" PRIMARY KEY ("key"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_rate_limit_counters_window" ON "rate_limit_counters"  ("window_started_at") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_rate_limit_counters_window"`,
    );
    await queryRunner.query(`DROP TABLE "rate_limit_counters"`);
  }
}
