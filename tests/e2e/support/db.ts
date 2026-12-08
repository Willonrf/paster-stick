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
export async function seedProduct(name: string) {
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
      `INSERT INTO products (slug, name, description, status, published_at)
       VALUES ($1, $2, '', 'PUBLICADO', now()) RETURNING id`,
      [slug, name],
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
