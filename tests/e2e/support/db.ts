import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Client } from "pg";

/** Abre uma conexão com o banco do app (mesmo DATABASE_URL), roda e fecha. */
export async function withDb<T>(
  run: (client: Client) => Promise<T>,
): Promise<T> {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

export const uniqueSuffix = () =>
  `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;

/**
 * Produto publicado com duas variantes, direto no banco (o cadastro pela tela
 * é coberto em catalog.spec.ts). 8 × 8 Vinil brilho R$ 10,00 e 12 × 12
 * Holográfico R$ 25,00.
 */
export async function seedProduct(
  name: string,
  options: { artworkId?: string; format?: string; imageUrl?: string } = {},
) {
  const slug = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const sku = (size: string, code: string) =>
    `PS-${slug.toUpperCase()}-${size}-${code}`;
  await withDb(async (db) => {
    const {
      rows: [{ id }],
    } = await db.query(
      `INSERT INTO products (slug, name, description, status, published_at, artwork_id, format, image_url)
       VALUES ($1, $2, '', 'PUBLICADO', now(), $3, $4, $5) RETURNING id`,
      [
        slug,
        name,
        options.artworkId ?? null,
        options.format ?? "QUADRADO",
        options.imageUrl ?? null,
      ],
    );
    await db.query(
      `INSERT INTO product_variants (product_id, size, material, sku, price_cents, active)
       VALUES ($1, '8x8', 'VINIL_BRILHO', $2, 1000, true),
              ($1, '12x12', 'HOLOGRAFICO', $3, 2500, true)`,
      [id, sku("8x8", "VB"), sku("12x12", "HO")],
    );
  });
  return { slug, name };
}

async function storeLocal(key: string, body: Buffer, contentType: string) {
  const file = join(process.env.LOCAL_STORAGE_DIR ?? ".storage", key);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, body);
  await writeFile(`${file}.meta.json`, JSON.stringify({ contentType }));
}

/** Estrela de 5 pontas numa caixa de 124 mm (12 cm + 2 mm de folga). */
function starPoints() {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 27 : 60;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    points.push(
      `${(62 + r * Math.cos(a)).toFixed(3)} ${(62 + r * Math.sin(a)).toFixed(3)}`,
    );
  }
  return points;
}

/**
 * Produto de arte já aprovada, com o arquivo de impressão no armazenamento
 * local (o caminho envio → curadoria → derivados é coberto em artworks.spec).
 * No contorno, a arte é uma estrela com o arquivo de corte dela.
 */
export async function seedArtworkProduct(
  name: string,
  options: { contour?: boolean } = {},
) {
  const { default: sharp } = await import("sharp");
  const format = options.contour ? "CONTORNO" : "QUADRADO";
  const png = options.contour
    ? await sharp(
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 124 124"><path d="M${starPoints().join("L")}Z" fill="#6D28D9"/></svg>`,
        ),
      )
        .png()
        .toBuffer()
    : await sharp({
        create: { width: 300, height: 300, channels: 3, background: "#6D28D9" },
      })
        .png()
        .toBuffer();
  const folder = `derivados/${crypto.randomUUID()}`;
  const printKey = `${folder}/impressao.png`;
  await storeLocal(printKey, png, "image/png");
  let cutKey: string | null = null;
  if (options.contour) {
    cutKey = `${folder}/corte.svg`;
    await storeLocal(
      cutKey,
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="124mm" height="124mm" viewBox="0 0 124 124"><path d="M${starPoints().join("L")}Z" fill="none" stroke="#000" stroke-width="0.25"/></svg>`,
      ),
      "image/svg+xml",
    );
  }
  const artworkId = await withDb(async (db) => {
    const {
      rows: [{ id }],
    } = await db.query(
      `INSERT INTO artworks (artist_id, title, format, status, submissions)
       VALUES ($1, $2, $3, 'PUBLICADA', 1) RETURNING id`,
      [crypto.randomUUID(), name, format],
    );
    await db.query(
      `INSERT INTO artwork_submissions (artwork_id, number, file_key, file_kind, file_size, license_version, authorship_declared_at, submitted_at, print_key, cut_key)
       VALUES ($1, 1, $2, 'PNG', $3, '1', now(), now(), $4, $5)`,
      [
        id,
        `artes/e2e/${crypto.randomUUID()}.png`,
        png.length,
        printKey,
        cutKey,
      ],
    );
    return id as string;
  });
  return seedProduct(name, { artworkId, format });
}

/** Remetente das etiquetas (a loja), exigido para comprar a etiqueta. */
const SENDER = {
  name: "Paster Stick",
  companyDocument: "11222333000181",
  stateRegister: null,
  phone: "11912345678",
  email: "envios@exemplo.com",
  street: "Av. Paulista",
  number: "1000",
  complement: null,
  district: "Bela Vista",
  city: "São Paulo",
  state: "SP",
};

/** Configuração de frete usada pelos testes (a mesma que o teste do /adm salva). */
export const configureShipping = () =>
  withDb((db) =>
    db.query(
      `UPDATE shipping_settings
       SET origin_postal_code = '01310100', free_shipping_min_cents = 15000,
           sender = $1`,
      [SENDER],
    ),
  );

export async function seedCoupon(code: string) {
  await withDb((db) =>
    db.query(
      `INSERT INTO coupons (code, kind, value, combinable) VALUES ($1, 'PERCENTUAL', 1000, true)`,
      [code],
    ),
  );
}

/** Templates de e-mail já enviados ao cliente (registro do módulo notification). */
export const emailsSentTo = (email: string) =>
  withDb(async (db) => {
    const { rows } = await db.query(
      `SELECT n.template FROM notifications n JOIN users u ON u.id::text = n.user_id
       WHERE u.email = $1 ORDER BY n.sent_at`,
      [email],
    );
    return rows.map((r: { template: string }) => r.template);
  });

/** Evento parado na dead letter (tipo único, para testes em paralelo). */
export async function seedDeadLetter(type: string) {
  return withDb(async (db) => {
    const { rows } = await db.query(
      `INSERT INTO outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts, last_error, dead_lettered_at)
       VALUES (gen_random_uuid(), $1, 1, gen_random_uuid()::text, '{"motivo":"teste"}', now(), now(), 10, 'Falha simulada no E2E', now())
       RETURNING id`,
      [type],
    );
    return rows[0].id as string;
  });
}
