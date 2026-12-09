import { MigrationInterface, QueryRunner } from "typeorm";

/** Arte da casa: produto sem artista ganha arte (artist_id nulo). */
export class AllowHouseArtworks1796834376877 implements MigrationInterface {
  name = "AllowHouseArtworks1796834376877";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artworks" ALTER COLUMN "artist_id" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Falha se já houver arte da casa: trate esses registros antes
    await queryRunner.query(
      `ALTER TABLE "artworks" ALTER COLUMN "artist_id" SET NOT NULL`,
    );
  }
}
