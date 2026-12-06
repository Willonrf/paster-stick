import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCatalog1796591594479 implements MigrationInterface {
  name = "CreateCatalog1796591594479";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "categories" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" text NOT NULL, "slug" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_420d9f679d41281f282f5bc7d09" UNIQUE ("slug"), CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "slug" text NOT NULL, "name" text NOT NULL, "description" text NOT NULL DEFAULT '', "category_id" uuid, "image_url" text, "featured" boolean NOT NULL DEFAULT false, "status" text NOT NULL DEFAULT 'RASCUNHO', "published_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_464f927ae360106b783ed0b4106" UNIQUE ("slug"), CONSTRAINT "CHK_products_status" CHECK ("status" IN ('RASCUNHO', 'PUBLICADO', 'DESPUBLICADO')), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_status_published" ON "products"  ("status", "published_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_category" ON "products"  ("category_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_variants" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "product_id" uuid NOT NULL, "size" text NOT NULL, "material" text NOT NULL, "sku" text NOT NULL, "price_cents" integer NOT NULL, "active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_46f236f21640f9da218a063a866" UNIQUE ("sku"), CONSTRAINT "UQ_product_variants_product_size_material" UNIQUE ("product_id", "size", "material"), CONSTRAINT "CHK_product_variants_price" CHECK ("price_cents" > 0), CONSTRAINT "CHK_product_variants_size" CHECK ("size" IN ('5x5', '8x8', '12x12')), CONSTRAINT "CHK_product_variants_material" CHECK ("material" IN ('VINIL_FOSCO', 'VINIL_BRILHO', 'HOLOGRAFICO')), CONSTRAINT "PK_281e3f2c55652d6a22c0aa59fd7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "catalog_settings" ("id" smallint NOT NULL, "production_days" integer NOT NULL, "new_badge_days" integer NOT NULL, "best_seller_count" integer NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_catalog_settings_single" CHECK ("id" = 1), CONSTRAINT "PK_cc0bd90d42c7787e3de96286065" PRIMARY KEY ("id"))`,
    );
    // Configuração única do catálogo; o prazo de produção (N9) começa em 5 dias úteis
    await queryRunner.query(
      `INSERT INTO "catalog_settings" ("id", "production_days", "new_badge_days", "best_seller_count") VALUES (1, 5, 30, 8)`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_9a5f6868c96e0069e699f33e124" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variants" ADD CONSTRAINT "FK_6343513e20e2deab45edfce1316" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "product_variants" DROP CONSTRAINT "FK_6343513e20e2deab45edfce1316"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_9a5f6868c96e0069e699f33e124"`,
    );
    await queryRunner.query(`DROP TABLE "catalog_settings"`);
    await queryRunner.query(`DROP TABLE "product_variants"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_products_category"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_products_status_published"`,
    );
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP TABLE "categories"`);
  }
}
