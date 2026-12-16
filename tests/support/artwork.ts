import type { DataSource } from "typeorm";

/**
 * Dá ao produto uma arte da casa com o arquivo de impressão já gerado, direto
 * no banco: publicar exige a arte pronta (L7), e o envio pela tela e os
 * derivados são cobertos nos testes da curadoria.
 */
export async function giveReadyArt(
  db: DataSource,
  productId: string,
): Promise<string> {
  const [{ format }] = await db.query(
    `SELECT format FROM products WHERE id = $1`,
    [productId],
  );
  const [{ id }] = await db.query(
    `INSERT INTO artworks (artist_id, title, format, status, submissions)
     VALUES (NULL, 'Arte de teste', $1, 'APROVADA', 1) RETURNING id`,
    [format],
  );
  await db.query(
    `INSERT INTO artwork_submissions (artwork_id, number, file_key, file_kind, file_size, license_version, authorship_declared_at, submitted_at, print_key)
     VALUES ($1, 1, $2, 'PNG', 1, 'CASA', now(), now(), $3)`,
    [id, `casa/${id}.png`, `derivados/${id}/impressao.png`],
  );
  await db.query(`UPDATE products SET artwork_id = $1 WHERE id = $2`, [
    id,
    productId,
  ]);
  return id as string;
}
