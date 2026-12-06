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
  getCurrentUser,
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
