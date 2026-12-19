import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cookieJar } from "../../../tests/support/cookies";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { notificationHandlers } from "@/modules/notification";
import { dispatchBatch, OutboxEventSchema } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import { requestEmailChange } from ".";
import { ReauthenticationRequiredError } from "./domain/access";
import { authActions } from "./infra/auth-actions";
import { createAuth, type Auth } from "./infra/auth";
import { BREACHED_PASSWORD_MESSAGE } from "./infra/breached-password";
import { sqlDevices } from "./infra/devices";

let db: DataSource;
let auth: Auth;
const mailer = createMemoryMailer();
const password = "adesivo-holografico-123";
const leaked = "senha-vazada-123456";
/** Fake do Have I Been Pwned: "fora" simula o serviço sem responder. */
let breachService: "ok" | "fora" = "ok";
const checked: string[] = [];

const CHROME_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const SAFARI_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

beforeAll(async () => {
  db = await openTestDatabase();
  auth = createAuth({
    databaseUrl: databaseUrlOf(db),
    secret: "segredo-de-teste-com-mais-de-32-caracteres",
    baseURL: "http://localhost:3000",
    mailer,
    async passwordBreachCheck(candidate) {
      checked.push(candidate);
      if (breachService === "fora") throw new Error("HIBP fora do ar");
      return candidate === leaked;
    },
  });
});

afterAll(async () => {
  await db.destroy();
});

async function signUp(email: string) {
  await auth.api.signUpEmail({ body: { name: "Ana", email, password } });
}

/** Entra de um aparelho (User-Agent) e devolve os cookies dele. */
async function signIn(email: string, userAgent: string, pass = password) {
  const jar = cookieJar();
  const { headers } = await auth.api.signInEmail({
    body: { email, password: pass },
    headers: new Headers({ "user-agent": userAgent }),
    returnHeaders: true,
  });
  jar.store(headers);
  return jar;
}

async function sessionOf(jar: ReturnType<typeof cookieJar>) {
  const session = await auth.api.getSession({ headers: jar.headers() });
  return session && { userId: session.user.id, id: session.session.id };
}

describe("senha vazada (AS1)", () => {
  it("o cadastro recusa senha que aparece em vazamentos", async () => {
    const result = await authActions(auth).signUp(new Headers(), {
      name: "Bia",
      email: "bia@exemplo.com",
      password: leaked,
    });
    expect(result).toEqual({ ok: false, error: BREACHED_PASSWORD_MESSAGE });
    const rows = await db.query("SELECT 1 FROM users WHERE email = $1", [
      "bia@exemplo.com",
    ]);
    expect(rows).toHaveLength(0);
  });

  it("o login não consulta o serviço; com o serviço fora, a senha passa", async () => {
    checked.length = 0;
    await signUp("caio@exemplo.com");
    expect(checked).toEqual([password]);
    await signIn("caio@exemplo.com", CHROME_WINDOWS);
    expect(checked).toEqual([password]);

    breachService = "fora";
    try {
      await signUp("duda@exemplo.com");
    } finally {
      breachService = "ok";
    }
    expect(await signIn("duda@exemplo.com", CHROME_WINDOWS)).toBeTruthy();
  });
});

describe("troca de senha com a conta aberta (AS2)", () => {
  it("pede a senha atual, recusa a vazada e desconecta os outros aparelhos", async () => {
    await signUp("eva@exemplo.com");
    const computer = await signIn("eva@exemplo.com", CHROME_WINDOWS);
    const phone = await signIn("eva@exemplo.com", SAFARI_IPHONE);
    const actions = authActions(auth);

    expect(
      await actions.changePassword(computer.headers(), {
        currentPassword: "senha-errada-123",
        newPassword: "outra-senha-forte-456",
      }),
    ).toEqual({ ok: false, error: "A senha atual está incorreta." });
    expect(
      await actions.changePassword(computer.headers(), {
        currentPassword: password,
        newPassword: leaked,
      }),
    ).toEqual({ ok: false, error: BREACHED_PASSWORD_MESSAGE });
    // As tentativas recusadas não derrubaram ninguém
    expect(await sessionOf(phone)).not.toBeNull();

    expect(
      await actions.changePassword(computer.headers(), {
        currentPassword: password,
        newPassword: "outra-senha-forte-456",
      }),
    ).toEqual({ ok: true, data: undefined });
    expect(await sessionOf(computer)).not.toBeNull();
    expect(await sessionOf(phone)).toBeNull();
    await expect(signIn("eva@exemplo.com", SAFARI_IPHONE)).rejects.toThrow();
    expect(
      await signIn("eva@exemplo.com", SAFARI_IPHONE, "outra-senha-forte-456"),
    ).toBeTruthy();
  });

  it("conta sem senha (só link de acesso) é orientada a criar uma", async () => {
    await signUp("fabi@exemplo.com");
    const jar = await signIn("fabi@exemplo.com", CHROME_WINDOWS);
    await db.query(
      `DELETE FROM accounts WHERE provider_id = 'credential'
         AND user_id = (SELECT id FROM users WHERE email = $1)`,
      ["fabi@exemplo.com"],
    );
    const result = await authActions(auth).changePassword(jar.headers(), {
      currentPassword: password,
      newPassword: "outra-senha-forte-456",
    });
    expect(result).toMatchObject({
      ok: false,
      error: expect.stringContaining("Esqueci a senha"),
    });
  });
});

describe("aparelhos conectados (AS4)", () => {
  it("lista os acessos da conta, o atual primeiro, e desconecta só os da própria conta", async () => {
    await signUp("gabi@exemplo.com");
    await signUp("hugo@exemplo.com");
    // O cadastro também abre uma sessão (sem User-Agent): sai antes de contar
    await db.query(
      `DELETE FROM sessions WHERE user_id IN
         (SELECT id FROM users WHERE email IN ($1, $2))`,
      ["gabi@exemplo.com", "hugo@exemplo.com"],
    );
    const computer = await signIn("gabi@exemplo.com", CHROME_WINDOWS);
    const phone = await signIn("gabi@exemplo.com", SAFARI_IPHONE);
    const tablet = await signIn("gabi@exemplo.com", SAFARI_IPHONE);
    const stranger = await signIn("hugo@exemplo.com", CHROME_WINDOWS);
    const me = (await sessionOf(computer))!;
    const phoneSession = (await sessionOf(phone))!;
    const strangerSession = (await sessionOf(stranger))!;

    const devices = await sqlDevices.list(db.manager, me.userId, me.id);
    expect(devices).toHaveLength(3);
    expect(devices[0]).toMatchObject({
      id: me.id,
      description: "Chrome no Windows",
      current: true,
    });
    expect(devices.slice(1).map((d) => [d.description, d.current])).toEqual([
      ["Safari no iPhone", false],
      ["Safari no iPhone", false],
    ]);

    // IDOR: o acesso de outra pessoa não é encontrado; o atual não sai por aqui
    expect(
      await sqlDevices.signOut(
        db.manager,
        me.userId,
        me.id,
        strangerSession.id,
      ),
    ).toBe(false);
    expect(await sqlDevices.signOut(db.manager, me.userId, me.id, me.id)).toBe(
      false,
    );
    expect(await sessionOf(stranger)).not.toBeNull();

    expect(
      await sqlDevices.signOut(db.manager, me.userId, me.id, phoneSession.id),
    ).toBe(true);
    // A sessão vence, mas o registro de acesso fica (Marco Civil, 6 meses)
    const [ended] = await db.query(
      `SELECT expires_at <= now() AS expired FROM sessions WHERE id = $1`,
      [phoneSession.id],
    );
    expect(ended).toEqual({ expired: true });
    expect(
      await sqlDevices.signOut(db.manager, me.userId, me.id, phoneSession.id),
    ).toBe(false);
    expect(await sessionOf(phone)).toBeNull();
    expect(await sessionOf(tablet)).not.toBeNull();

    expect(await sqlDevices.signOutOthers(db.manager, me.userId, me.id)).toBe(
      1,
    );
    expect(await sessionOf(tablet)).toBeNull();
    expect(await sessionOf(computer)).not.toBeNull();
    expect(await sessionOf(stranger)).not.toBeNull();
    expect(await sqlDevices.list(db.manager, me.userId, me.id)).toHaveLength(1);
  });
});

describe("meus dados (L2)", () => {
  it("troca o nome", async () => {
    await signUp("iara@exemplo.com");
    const jar = await signIn("iara@exemplo.com", CHROME_WINDOWS);
    expect(
      await authActions(auth).updateName(jar.headers(), "Iara Recortes"),
    ).toEqual({ ok: true, data: undefined });
    const [row] = await db.query("SELECT name FROM users WHERE email = $1", [
      "iara@exemplo.com",
    ]);
    expect(row.name).toBe("Iara Recortes");
  });

  it("troca o e-mail só depois do link enviado ao endereço novo", async () => {
    await signUp("joao@exemplo.com");
    await signUp("ocupado@exemplo.com");
    // Conta com o e-mail já confirmado: a troca mantém a confirmação
    await db.query(
      "UPDATE users SET email_verified = true WHERE email = 'joao@exemplo.com'",
    );
    const jar = await signIn("joao@exemplo.com", CHROME_WINDOWS);
    const actions = authActions(auth);

    // E-mail de outra conta: mesma resposta, sem envio
    mailer.sent.length = 0;
    expect(
      await actions.changeEmail(jar.headers(), "ocupado@exemplo.com"),
    ).toEqual({ ok: true, data: undefined });
    expect(mailer.sent).toEqual([]);

    expect(
      await actions.changeEmail(jar.headers(), "joao.novo@exemplo.com"),
    ).toEqual({ ok: true, data: undefined });
    expect(mailer.sent).toHaveLength(1);
    const [sent] = mailer.sent;
    expect(sent.to).toBe("joao.novo@exemplo.com");
    expect(sent.subject).toBe(
      "Confirme o novo e-mail da sua conta na Paster Stick",
    );
    // Antes do link, nada muda
    const emailOf = async () =>
      (
        await db.query(
          "SELECT email, email_verified FROM users WHERE name = 'Ana' AND email LIKE 'joao%'",
        )
      )[0];
    expect(await emailOf()).toEqual({
      email: "joao@exemplo.com",
      email_verified: true,
    });

    const url = sent.text.match(/https?:\/\/\S+verify-email\S+/)![0];
    const response = await auth.handler(
      new Request(url, { headers: jar.headers() }),
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain(
      "/conta/dados?email=alterado",
    );
    expect(await emailOf()).toEqual({
      email: "joao.novo@exemplo.com",
      email_verified: true,
    });
  });

  it("pede login recente e recusa o mesmo e-mail", async () => {
    const user = {
      id: "u-dados",
      email: "kai@exemplo.com",
      name: "Kai",
      roles: ["CLIENTE" as const],
      twoFactorEnabled: false,
      emailVerified: true,
    };
    const old = new Date(Date.now() - 16 * 60_000);
    await expect(
      requestEmailChange(
        { ...user, authenticatedAt: old },
        new Headers(),
        "kai.novo@exemplo.com",
      ),
    ).rejects.toBeInstanceOf(ReauthenticationRequiredError);
    expect(
      await requestEmailChange(
        { ...user, authenticatedAt: new Date() },
        new Headers(),
        "KAI@exemplo.com",
      ),
    ).toEqual({ ok: false, error: "Este já é o e-mail da conta." });
  });
});

describe("avisos de mudança na conta (AS3)", () => {
  const eventsOf = async (type: string, userId: string) =>
    (
      await db.manager.find(OutboxEventSchema, {
        where: { type, aggregateId: userId },
      })
    ).map((e) => ({ version: e.version, payload: e.payload }));

  it("senha, e-mail e 2FA publicam o aviso na mesma transação; o e-mail vai a quem precisa saber", async () => {
    await signUp("lara@exemplo.com");
    const jar = await signIn("lara@exemplo.com", CHROME_WINDOWS);
    const userId = (await sessionOf(jar))!.userId;
    const actions = authActions(auth);

    // Nome não é mudança sensível: nenhum aviso
    await actions.updateName(jar.headers(), "Lara Adesivos");
    expect(await eventsOf("usuario.email_alterado", userId)).toEqual([]);

    await actions.changePassword(jar.headers(), {
      currentPassword: password,
      newPassword: "outra-senha-forte-456",
    });
    expect(await eventsOf("usuario.senha_alterada", userId)).toEqual([
      {
        version: 1,
        payload: { userId, name: "Lara Adesivos", email: "lara@exemplo.com" },
      },
    ]);

    mailer.sent.length = 0;
    await actions.changeEmail(jar.headers(), "lara.nova@exemplo.com");
    const url = mailer.sent[0].text.match(/https?:\/\/\S+verify-email\S+/)![0];
    await auth.handler(new Request(url, { headers: jar.headers() }));
    expect(await eventsOf("usuario.email_alterado", userId)).toEqual([
      {
        version: 1,
        payload: {
          userId,
          name: "Lara Adesivos",
          oldEmail: "lara@exemplo.com",
          newEmail: "lara.nova@exemplo.com",
        },
      },
    ]);

    await db.query("UPDATE users SET two_factor_enabled = true WHERE id = $1", [
      userId,
    ]);
    await db.query(
      "UPDATE users SET two_factor_enabled = false WHERE id = $1",
      [userId],
    );
    expect(await eventsOf("usuario.2fa_desligado", userId)).toEqual([
      {
        version: 1,
        payload: {
          userId,
          name: "Lara Adesivos",
          email: "lara.nova@exemplo.com",
        },
      },
    ]);

    // O worker manda cada aviso uma vez, mesmo com reentrega
    mailer.sent.length = 0;
    const handlers = notificationHandlers({
      mailer,
      siteUrl: "https://loja.exemplo",
    });
    await dispatchBatch({ dataSource: db, handlers });
    await db.query(
      "UPDATE outbox_events SET processed_at = NULL WHERE aggregate_id = $1",
      [userId],
    );
    await db.query("DELETE FROM processed_events");
    await dispatchBatch({ dataSource: db, handlers });
    const alerts = mailer.sent
      // Só os desta conta (os outros testes também trocaram senhas)
      .filter(
        (m) => m.to.startsWith("lara") && !m.subject.startsWith("Boas-vindas"),
      )
      .map((m) => [m.to, m.subject]);
    expect(alerts.sort()).toEqual(
      [
        [
          "lara.nova@exemplo.com",
          "A verificação em duas etapas foi desligada na sua conta",
        ],
        [
          "lara@exemplo.com",
          "A senha da sua conta na Paster Stick foi trocada",
        ],
        // A troca de e-mail avisa o endereço antigo
        [
          "lara@exemplo.com",
          "O e-mail da sua conta na Paster Stick foi trocado",
        ],
      ].sort(),
    );
  });

  it("a anonimização (LGPD) não avisa ninguém", async () => {
    await signUp("mel@exemplo.com");
    const [{ id }] = await db.query(
      "SELECT id FROM users WHERE email = 'mel@exemplo.com'",
    );
    await db.query("UPDATE users SET two_factor_enabled = true WHERE id = $1", [
      id,
    ]);
    await db.query(
      `UPDATE users SET email = 'excluida-' || id || '@anonimo.invalid',
              two_factor_enabled = false, anonymized_at = now()
        WHERE id = $1`,
      [id],
    );
    expect(await eventsOf("usuario.email_alterado", id)).toEqual([]);
    expect(await eventsOf("usuario.2fa_desligado", id)).toEqual([]);
  });
});
