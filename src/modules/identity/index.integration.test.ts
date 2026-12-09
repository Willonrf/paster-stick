import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import {
  AccessDeniedError,
  assignRoles,
  auth,
  authRouteHandlers,
  closeMyAccount,
  getCurrentUser,
  getMyAccountData,
  grantRolesByEmail,
} from ".";

// Exercita a API pública como o Next.js a usa: instâncias criadas a partir do ambiente.
let db: DataSource;
const env = { ...process.env };

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
  process.env.BETTER_AUTH_SECRET = "segredo-de-teste-com-mais-de-32-caracteres";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("API pública de identity", () => {
  it("expõe as rotas do Better Auth", async () => {
    const ok = await authRouteHandlers.GET(
      new Request("http://localhost:3000/api/auth/ok"),
    );
    expect(await ok.json()).toEqual({ ok: true });

    const signUp = await authRouteHandlers.POST(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "Rota",
          email: "rota@exemplo.com",
          password: "adesivo-holografico-123",
        }),
      }),
    );
    expect(signUp.status).toBe(200);
    const cookie = signUp.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    expect(await getCurrentUser(new Headers({ cookie }))).toMatchObject({
      email: "rota@exemplo.com",
      roles: ["CLIENTE"],
    });
  });

  it("concede papéis pelo sistema e exige ADMIN para alterar", async () => {
    expect(
      await auth().signUp(new Headers(), {
        name: "Chefe",
        email: "chefe@exemplo.com",
        password: "adesivo-holografico-123",
      }),
    ).toEqual({ ok: true, data: undefined });

    await grantRolesByEmail("chefe@exemplo.com", ["ADMIN"]);
    const [{ id, roles }] = await db.query(
      "SELECT id, roles FROM users WHERE email = 'chefe@exemplo.com'",
    );
    expect(roles).toEqual(["CLIENTE", "ADMIN"]);
    await expect(
      grantRolesByEmail("ninguem@exemplo.com", ["ADMIN"]),
    ).rejects.toThrow("Usuário não encontrado: ninguem@exemplo.com");

    const cliente = {
      id: crypto.randomUUID(),
      email: "c@exemplo.com",
      name: "C",
      roles: ["CLIENTE" as const],
      twoFactorEnabled: false,
    };
    await expect(
      assignRoles({ actor: cliente, userId: id, roles: ["CLIENTE"] }),
    ).rejects.toThrow(AccessDeniedError);
  });
});

describe("exclusão da conta (LGPD)", () => {
  async function signedIn(email: string) {
    const response = await authRouteHandlers.POST(
      new Request("http://localhost:3000/api/auth/sign-up/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost:3000",
        },
        body: JSON.stringify({
          name: "Bia Exclui",
          email,
          password: "adesivo-holografico-123",
        }),
      }),
    );
    const cookie = response.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const user = (await getCurrentUser(new Headers({ cookie })))!;
    return { user, cookie };
  }

  it("anonimiza, apaga login e sessões e publica usuario.anonimizado", async () => {
    const { user, cookie } = await signedIn("bia.exclui@exemplo.com");
    expect(await getMyAccountData(user)).toMatchObject({
      email: "bia.exclui@exemplo.com",
      name: "Bia Exclui",
      roles: ["CLIENTE"],
    });
    await expect(
      closeMyAccount(user, { confirmEmail: "outra@exemplo.com" }),
    ).rejects.toThrow("Digite o e-mail da sua conta");

    // Pedido em andamento impede; terminado, libera
    const orderId = crypto.randomUUID();
    await db.query(
      `INSERT INTO orders (id, customer_id, customer_email, customer_name, status, subtotal_cents, discount_cents, shipping_cents, total_cents, shipping_service, shipping_days, shipping_address, payment_method, expires_at)
       VALUES ($1, $2, 'bia.exclui@exemplo.com', 'Bia Exclui', 'PAGO', 1000, 0, 0, 1000, 'PAC', 5, '{}'::jsonb, 'PIX', now())`,
      [orderId, user.id],
    );
    await expect(
      closeMyAccount(user, { confirmEmail: "bia.exclui@exemplo.com" }),
    ).rejects.toThrow("pedidos em andamento");
    await db.query(`UPDATE orders SET status = 'ENTREGUE' WHERE id = $1`, [
      orderId,
    ]);

    await closeMyAccount(user, { confirmEmail: "BIA.EXCLUI@exemplo.com" });
    const [row] = await db.query(
      `SELECT name, email, anonymized_at FROM users WHERE id = $1`,
      [user.id],
    );
    expect(row).toMatchObject({
      name: "Conta excluída",
      email: `excluida-${user.id}@anonimo.invalid`,
      anonymized_at: expect.any(Date),
    });
    for (const table of ["accounts", "sessions"]) {
      const [{ count }] = await db.query(
        `SELECT count(*)::int AS count FROM ${table} WHERE user_id = $1`,
        [user.id],
      );
      expect(count).toBe(0);
    }
    expect(await getCurrentUser(new Headers({ cookie }))).toBeNull();
    expect(
      await auth().signIn(new Headers(), {
        email: "bia.exclui@exemplo.com",
        password: "adesivo-holografico-123",
      }),
    ).toMatchObject({ ok: false });

    const events = await db.query(
      `SELECT payload FROM outbox_events WHERE type = 'usuario.anonimizado' AND aggregate_id = $1`,
      [user.id],
    );
    expect(events).toEqual([
      {
        payload: {
          userId: user.id,
          anonymizedEmail: `excluida-${user.id}@anonimo.invalid`,
        },
      },
    ]);
    // Auditoria sem o e-mail antigo
    const [audit] = await db.query(
      `SELECT before, after FROM audit_logs WHERE action = 'identity.conta_anonimizada' AND entity_id = $1`,
      [user.id],
    );
    expect(JSON.stringify(audit)).not.toContain("bia.exclui");
  });

  it("artista e equipe não excluem pela tela", async () => {
    const { user } = await signedIn("artista.exclui@exemplo.com");
    await expect(
      closeMyAccount(
        { ...user, roles: ["CLIENTE", "ARTISTA"] },
        { confirmEmail: user.email },
      ),
    ).rejects.toThrow("Contas de artista");
  });
});
