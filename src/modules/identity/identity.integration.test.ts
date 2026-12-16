import * as OTPAuth from "otpauth";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cookieJar } from "../../../tests/support/cookies";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { recordAuditLog } from "@/modules/audit";
import { notificationHandlers } from "@/modules/notification";
import { dispatchBatch, OutboxEventSchema } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import { makeAssignRoles } from "./application/assign-roles";
import {
  AccessDeniedError,
  ReauthenticationRequiredError,
} from "./domain/access";
import { authActions } from "./infra/auth-actions";
import { createAuth, type Auth } from "./infra/auth";
import { purgeExpiredAuthData } from "./infra/retention";
import { sendAuthorizedPasswordReset } from "./infra/authorized-reset";
import { resetTwoFactor } from "./infra/two-factor-reset";
import { sessionUser } from "./infra/session";
import { sqlUserRolesRepository } from "./infra/user-roles.repository";

let db: DataSource;
let auth: Auth;
const mailer = createMemoryMailer();
const password = "adesivo-holografico-123";

beforeAll(async () => {
  db = await openTestDatabase();
  auth = createAuth({
    databaseUrl: databaseUrlOf(db),
    secret: "segredo-de-teste-com-mais-de-32-caracteres",
    baseURL: "http://localhost:3000",
    mailer,
  });
});

afterAll(async () => {
  await (
    await auth.$context
  ).internalAdapter;
  await db.destroy();
});

async function signUp(email: string, name = "Ana Clara") {
  const jar = cookieJar();
  const { headers } = await auth.api.signUpEmail({
    body: { name, email, password },
    returnHeaders: true,
  });
  jar.store(headers);
  return jar;
}

async function signIn(email: string) {
  const jar = cookieJar();
  const { headers, response } = await auth.api.signInEmail({
    body: { email, password },
    returnHeaders: true,
  });
  jar.store(headers);
  return { jar, response };
}

const userRow = async (email: string) =>
  (
    await db.query(
      "SELECT id, roles, two_factor_enabled FROM users WHERE email = $1",
      [email],
    )
  )[0] as { id: string; roles: string[]; two_factor_enabled: boolean };

describe("cadastro", () => {
  it("cria cliente, publica usuario.cadastrado e envia boas-vindas uma vez", async () => {
    const jar = await signUp("ana@exemplo.com");
    const row = await userRow("ana@exemplo.com");
    expect(row.roles).toEqual(["CLIENTE"]);
    expect(row.two_factor_enabled).toBe(false);

    const events = await db.manager.find(OutboxEventSchema, {
      where: { type: "usuario.cadastrado", aggregateId: row.id },
    });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      version: 1,
      payload: { userId: row.id, email: "ana@exemplo.com", name: "Ana Clara" },
    });

    const handlers = notificationHandlers({ mailer });
    await dispatchBatch({ dataSource: db, handlers });
    // reentrega do mesmo evento (at-least-once) não reenvia o e-mail
    await db.manager.update(OutboxEventSchema, events[0].id, {
      processedAt: null,
    });
    await db.query("DELETE FROM processed_events");
    await dispatchBatch({ dataSource: db, handlers });

    // Dois e-mails: a confirmação do endereço, na hora (leva token, não passa
    // pela fila), e as boas-vindas, uma vez só pelo evento
    const subjects = mailer.sent
      .filter((m) => m.to === "ana@exemplo.com")
      .map((m) => m.subject);
    expect(subjects.sort()).toEqual([
      "Boas-vindas à Paster Stick",
      "Confirme seu e-mail na Paster Stick",
    ]);

    const user = await sessionUser(auth, jar.headers());
    expect(user).toMatchObject({
      email: "ana@exemplo.com",
      roles: ["CLIENTE"],
      twoFactorEnabled: false,
      emailVerified: false,
    });
  });

  it("não deixa o cadastro escolher o próprio papel", async () => {
    const attempt = auth.api
      .signUpEmail({
        body: {
          name: "Esperto",
          email: "esperto@exemplo.com",
          password,
          roles: ["ADMIN"],
        } as never,
      })
      .then(
        () => "aceito",
        () => "recusado",
      );
    const outcome = await attempt;
    const row = await userRow("esperto@exemplo.com");
    // Recusar ou ignorar são aceitáveis; gravar ADMIN nunca.
    if (outcome === "aceito") expect(row.roles).toEqual(["CLIENTE"]);
    else expect(row).toBeUndefined();
  });

  it("guarda a senha com Argon2id", async () => {
    const [{ password: digest }] = await db.query(
      `SELECT a.password FROM accounts a JOIN users u ON u.id = a.user_id
       WHERE u.email = 'ana@exemplo.com'`,
    );
    expect(digest).toMatch(/^\$argon2id\$/);
  });

  it("sem cookie não há usuário", async () => {
    expect(await sessionUser(auth, new Headers())).toBeNull();
  });
});

describe("authActions", () => {
  it("traduz erros para a interface", async () => {
    const actions = authActions(auth);
    expect(
      await actions.signIn(new Headers(), {
        email: "ana@exemplo.com",
        password: "senha-errada-123",
      }),
    ).toEqual({ ok: false, error: "E-mail ou senha incorretos." });
    expect(
      await actions.signUp(new Headers(), {
        name: "Ana",
        email: "ana@exemplo.com",
        password,
      }),
    ).toEqual({
      ok: false,
      error:
        "Já existe uma conta com este e-mail. Entre ou peça um link de acesso.",
    });
    expect(
      await actions.signUp(new Headers(), {
        name: "Bia",
        email: "bia@exemplo.com",
        password: "curta",
      }),
    ).toEqual({
      ok: false,
      error: "A senha precisa ter ao menos 10 caracteres.",
    });
    expect(await actions.verifyTotp(new Headers(), "123456")).toMatchObject({
      ok: false,
    });
  });

  it("cadastra e entra com sucesso", async () => {
    const actions = authActions(auth);
    expect(
      await actions.signUp(new Headers(), {
        name: "Caio",
        email: "caio@exemplo.com",
        password,
      }),
    ).toEqual({ ok: true, data: undefined });
    expect(
      await actions.signIn(new Headers(), {
        email: "caio@exemplo.com",
        password,
      }),
    ).toEqual({ ok: true, data: { twoFactor: false } });
  });
});

describe("link mágico", () => {
  it("envia para clientes e nunca para a equipe", async () => {
    await signUp("equipe@exemplo.com", "Equipe");
    const { id } = await userRow("equipe@exemplo.com");
    await db.query(`UPDATE users SET roles = '["ADMIN"]' WHERE id = $1`, [id]);

    const before = mailer.sent.length;
    const actions = authActions(auth);
    for (const email of ["ana@exemplo.com", "equipe@exemplo.com"]) {
      expect(
        await actions.requestMagicLink(new Headers(), {
          email,
          callbackURL: "/conta",
        }),
      ).toEqual({ ok: true, data: undefined });
    }
    const sent = mailer.sent.slice(before);
    expect(sent.map((m) => m.to)).toEqual(["ana@exemplo.com"]);
    expect(sent[0].text).toContain("/api/auth/magic-link/verify?token=");
  });
});

describe("2FA e papéis da equipe", () => {
  const email = "admin@exemplo.com";
  let totp: OTPAuth.TOTP;

  it("ativa o 2FA com senha e código do autenticador", async () => {
    const jar = await signUp(email, "Admin");
    const enabled = await authActions(auth).enableTwoFactor(
      jar.headers(),
      password,
    );
    if (!enabled.ok) throw new Error(enabled.error);
    expect(enabled.data.backupCodes.length).toBeGreaterThan(0);
    totp = OTPAuth.URI.parse(enabled.data.totpURI) as OTPAuth.TOTP;

    expect(
      await authActions(auth).enableTwoFactor(
        jar.headers(),
        "senha-errada-123",
      ),
    ).toEqual({ ok: false, error: "Senha incorreta." });

    const { headers } = await auth.api.verifyTOTP({
      headers: jar.headers(),
      body: { code: totp.generate() },
      returnHeaders: true,
    });
    jar.store(headers);
    expect((await userRow(email)).two_factor_enabled).toBe(true);
  });

  it("exige o código no próximo login", async () => {
    const { jar, response } = await signIn(email);
    expect(response).toMatchObject({ twoFactorRedirect: true });
    expect(await sessionUser(auth, jar.headers())).toBeNull();

    const { headers } = await auth.api.verifyTOTP({
      headers: jar.headers(),
      body: { code: totp.generate() },
      returnHeaders: true,
    });
    jar.store(headers);
    expect(await sessionUser(auth, jar.headers())).toMatchObject({
      email,
      twoFactorEnabled: true,
      authenticatedAt: expect.any(Date),
    });
  });

  it("as ações conferem o código e encerram a sessão", async () => {
    const { jar } = await signIn(email);
    const actions = authActions(auth);
    expect(await actions.verifyTotp(jar.headers(), totp.generate())).toEqual({
      ok: true,
      data: undefined,
    });

    const session = await signIn(email);
    const { headers } = await auth.api.verifyTOTP({
      headers: session.jar.headers(),
      body: { code: totp.generate() },
      returnHeaders: true,
    });
    session.jar.store(headers);
    expect(await sessionUser(auth, session.jar.headers())).not.toBeNull();
    await actions.signOut(session.jar.headers());
    expect(await sessionUser(auth, session.jar.headers())).toBeNull();
  });

  it("troca do BETTER_AUTH_SECRET: o 2FA gravado antes continua valendo", async () => {
    // Sessão aberta antes da troca
    const before = await signIn(email);
    const { headers: verified } = await auth.api.verifyTOTP({
      headers: before.jar.headers(),
      body: { code: totp.generate() },
      returnHeaders: true,
    });
    before.jar.store(verified);
    expect(await sessionUser(auth, before.jar.headers())).not.toBeNull();

    // Segredo novo como versão atual; o antigo fica como legado (decifra)
    const rotated = createAuth({
      databaseUrl: databaseUrlOf(db),
      secret: "segredo-de-teste-com-mais-de-32-caracteres",
      secrets: [
        { version: 1, value: "segredo-novo-da-rotacao-com-mais-de-32" },
      ],
      baseURL: "http://localhost:3000",
      mailer,
    });
    // O cookie é assinado com o segredo atual: quem estava logado entra de novo
    expect(await sessionUser(rotated, before.jar.headers())).toBeNull();

    const jar = cookieJar();
    const { headers, response } = await rotated.api.signInEmail({
      body: { email, password },
      returnHeaders: true,
    });
    jar.store(headers);
    expect(response).toMatchObject({ twoFactorRedirect: true });
    // O segredo do TOTP foi cifrado com o segredo antigo e ainda abre
    const { headers: second } = await rotated.api.verifyTOTP({
      headers: jar.headers(),
      body: { code: totp.generate() },
      returnHeaders: true,
    });
    jar.store(second);
    expect(await sessionUser(rotated, jar.headers())).toMatchObject({ email });

    // Sem o legado, o 2FA gravado antes não abre mais: por isso o antigo
    // fica em BETTER_AUTH_SECRET até a equipe reativar o 2FA
    const withoutLegacy = createAuth({
      databaseUrl: databaseUrlOf(db),
      secret: "segredo-novo-da-rotacao-com-mais-de-32",
      baseURL: "http://localhost:3000",
      mailer,
    });
    const third = cookieJar();
    const signedIn = await withoutLegacy.api.signInEmail({
      body: { email, password },
      returnHeaders: true,
    });
    third.store(signedIn.headers);
    await expect(
      withoutLegacy.api.verifyTOTP({
        headers: third.headers(),
        body: { code: totp.generate() },
      }),
    ).rejects.toThrow();
  });

  it("só um ADMIN com 2FA altera papéis, sempre com auditoria", async () => {
    const assignRoles = makeAssignRoles({
      repository: sqlUserRolesRepository,
      recordAuditLog,
    });
    const admin = await userRow(email);
    const ana = await userRow("ana@exemplo.com");

    // bootstrap pelo sistema
    await db.transaction((m) =>
      assignRoles(m, {
        actor: null,
        userId: admin.id,
        roles: ["CLIENTE", "ADMIN"],
      }),
    );
    const actor = {
      id: admin.id,
      email,
      name: "Admin",
      roles: ["CLIENTE", "ADMIN"] as const,
      twoFactorEnabled: true,
      authenticatedAt: new Date(),
    };

    await db.transaction((m) =>
      assignRoles(m, {
        actor: { ...actor, roles: [...actor.roles] },
        userId: ana.id,
        roles: ["CLIENTE", "ARTISTA"],
        ip: "203.0.113.9",
      }),
    );
    expect((await userRow("ana@exemplo.com")).roles).toEqual([
      "CLIENTE",
      "ARTISTA",
    ]);

    const logs = await db.query(
      `SELECT actor_id, action, before, after, ip FROM audit_logs
       WHERE entity_id = $1`,
      [ana.id],
    );
    expect(logs).toEqual([
      {
        actor_id: admin.id,
        action: "identity.papeis_alterados",
        before: { roles: ["CLIENTE"] },
        after: { roles: ["CLIENTE", "ARTISTA"] },
        ip: "203.0.113.9",
      },
    ]);

    // Login de mais de 15 min: pede para entrar de novo, sem alterar nada
    await expect(
      db.transaction((m) =>
        assignRoles(m, {
          actor: {
            ...actor,
            roles: [...actor.roles],
            authenticatedAt: new Date(Date.now() - 16 * 60_000),
          },
          userId: ana.id,
          roles: ["CLIENTE"],
        }),
      ),
    ).rejects.toThrow(ReauthenticationRequiredError);

    await expect(
      db.transaction((m) =>
        assignRoles(m, {
          actor: { ...actor, id: ana.id, roles: ["CLIENTE", "ARTISTA"] },
          userId: admin.id,
          roles: ["CLIENTE"],
        }),
      ),
    ).rejects.toThrow(AccessDeniedError);

    await expect(
      db.transaction((m) =>
        assignRoles(m, {
          actor: { ...actor, roles: ["ADMIN"] },
          userId: admin.id,
          roles: ["CLIENTE"],
        }),
      ),
    ).rejects.toThrow("não pode remover o próprio acesso");

    await expect(
      db.transaction((m) =>
        assignRoles(m, {
          actor: { ...actor, roles: ["ADMIN"] },
          userId: ana.id,
          roles: ["DONO"],
        }),
      ),
    ).rejects.toThrow("Papéis inválidos: DONO");

    await expect(
      db.transaction((m) =>
        assignRoles(m, {
          actor: { ...actor, roles: ["ADMIN"] },
          userId: crypto.randomUUID(),
          roles: ["CLIENTE"],
        }),
      ),
    ).rejects.toThrow("Usuário não encontrado");

    await expect(db.query("UPDATE audit_logs SET ip = NULL")).rejects.toThrow(
      "audit_logs é somente de inserção",
    );
    await expect(
      recordAuditLog(db.manager, {
        actorId: null,
        action: "teste.fora_de_transacao",
        entityType: "x",
        entityId: "1",
      }),
    ).rejects.toThrow("dentro da transação");
  });

  it("a sessão da equipe vence 12 h depois do login, mesmo em uso", async () => {
    // Aqui `email` já é ADMIN (teste anterior)
    const { jar } = await signIn(email);
    const { headers } = await auth.api.verifyTOTP({
      headers: jar.headers(),
      body: { code: totp.generate() },
      returnHeaders: true,
    });
    jar.store(headers);
    const in11h = new Date(Date.now() + 11 * 3_600_000);
    expect(await sessionUser(auth, jar.headers(), in11h)).toMatchObject({
      email,
    });
    const in13h = new Date(Date.now() + 13 * 3_600_000);
    expect(await sessionUser(auth, jar.headers(), in13h)).toBeNull();
    // Revogada: nem no horário atual volta
    expect(await sessionUser(auth, jar.headers())).toBeNull();
  });

  it("encontra usuário por e-mail", async () => {
    const id = await sqlUserRolesRepository.findIdByEmail(
      db.manager,
      " ANA@exemplo.com ",
    );
    expect(id).toBe((await userRow("ana@exemplo.com")).id);
    expect(
      await sqlUserRolesRepository.findIdByEmail(db.manager, "x@y.z"),
    ).toBeNull();
  });

  it("lê a data de cadastro do usuário", async () => {
    const { id } = await userRow("ana@exemplo.com");
    const createdAt = await sqlUserRolesRepository.findCreatedAt(
      db.manager,
      id,
    );
    expect(createdAt).toBeInstanceOf(Date);
    expect(
      await sqlUserRolesRepository.findCreatedAt(
        db.manager,
        "00000000-0000-0000-0000-000000000000",
      ),
    ).toBeNull();
    expect(
      await sqlUserRolesRepository.findCreatedAt(db.manager, "ana"),
    ).toBeNull();
  });
});

describe("retenção da autenticação", () => {
  it("apaga links vencidos, falhas de login antigas e sessões vencidas há 6 meses", async () => {
    const jar = await signUp("retencao@exemplo.com", "Rita Retenção");
    const { id } = await userRow("retencao@exemplo.com");
    await db.query(
      `INSERT INTO sessions (expires_at, token, user_id, updated_at) VALUES
        (now() - interval '7 months', 'sessao-vencida-retencao', $1, now()),
        (now() - interval '1 day', 'sessao-marco-civil-retencao', $1, now())`,
      [id],
    );
    await db.query(
      `INSERT INTO verifications (identifier, value, expires_at, updated_at) VALUES
        ('reset-password:vencido-retencao', $1, now() - interval '1 minute', now()),
        ('reset-password:valido-retencao', $1, now() + interval '10 minutes', now())`,
      [id],
    );
    await db.query(
      `INSERT INTO login_failures (email, failures, locked_until, last_failure_at) VALUES
        ('antiga@exemplo.com', 3, NULL, now() - interval '2 days'),
        ('bloqueada@exemplo.com', 9, now() + interval '30 minutes', now() - interval '2 days'),
        ('recente@exemplo.com', 2, NULL, now())`,
    );

    const purged = await purgeExpiredAuthData(db.manager);
    expect(purged.sessions).toBeGreaterThanOrEqual(1);
    expect(purged.verifications).toBeGreaterThanOrEqual(1);
    expect(purged.loginFailures).toBeGreaterThanOrEqual(1);

    expect(
      await db.query(
        `SELECT 1 FROM sessions WHERE token = 'sessao-vencida-retencao'`,
      ),
    ).toEqual([]);
    // Vencida há menos de 6 meses fica (registro de acesso do Marco Civil)
    expect(
      await db.query(
        `SELECT 1 FROM sessions WHERE token = 'sessao-marco-civil-retencao'`,
      ),
    ).toHaveLength(1);
    // A sessão em uso continua
    expect(await sessionUser(auth, jar.headers())).toMatchObject({
      email: "retencao@exemplo.com",
    });
    const identifiers = (
      await db.query(
        `SELECT identifier FROM verifications WHERE identifier LIKE '%-retencao'`,
      )
    ).map((row: { identifier: string }) => row.identifier);
    expect(identifiers).toEqual(["reset-password:valido-retencao"]);
    const emails = (
      await db.query(
        `SELECT email FROM login_failures WHERE email IN ('antiga@exemplo.com', 'bloqueada@exemplo.com', 'recente@exemplo.com') ORDER BY email`,
      )
    ).map((row: { email: string }) => row.email);
    expect(emails).toEqual(["bloqueada@exemplo.com", "recente@exemplo.com"]);
  });
});

describe("redefinição do 2FA por outro ADMIN", () => {
  const reason = "Identidade conferida por videochamada";

  async function staffWithTwoFactor(email: string, roles: string[]) {
    await signUp(email, "Equipe");
    const { id } = await userRow(email);
    await db.query(
      `UPDATE users SET roles = $2::jsonb, two_factor_enabled = true WHERE id = $1`,
      [id, JSON.stringify(roles)],
    );
    await db.query(
      `INSERT INTO two_factors (secret, backup_codes, user_id, verified) VALUES ('x', 'y', $1, true)`,
      [id],
    );
    return id;
  }

  it("só outro ADMIN com 2FA, com motivo; encerra as sessões e audita", async () => {
    const adminId = await staffWithTwoFactor("chefe.2fa@exemplo.com", [
      "CLIENTE",
      "ADMIN",
    ]);
    const targetId = await staffWithTwoFactor("operador.2fa@exemplo.com", [
      "CLIENTE",
      "OPERADOR_PRODUCAO",
    ]);
    const session = await signIn("operador.2fa@exemplo.com");
    const reset = (email: string, adminEmail: string, why = reason) =>
      db.transaction((manager) =>
        resetTwoFactor(manager, recordAuditLog, {
          email,
          adminEmail,
          reason: why,
        }),
      );

    await expect(
      reset("operador.2fa@exemplo.com", "chefe.2fa@exemplo.com", "porque"),
    ).rejects.toThrow("motivo");
    await expect(
      reset("chefe.2fa@exemplo.com", "chefe.2fa@exemplo.com"),
    ).rejects.toThrow("Outro ADMIN");
    await expect(
      reset("chefe.2fa@exemplo.com", "operador.2fa@exemplo.com"),
    ).rejects.toThrow("ADMIN com o 2FA");
    await expect(
      reset("ninguem@exemplo.com", "chefe.2fa@exemplo.com"),
    ).rejects.toThrow("não encontrado");

    await reset("Operador.2FA@exemplo.com", "chefe.2fa@exemplo.com");
    expect((await userRow("operador.2fa@exemplo.com")).two_factor_enabled).toBe(
      false,
    );
    expect(
      await db.query(`SELECT 1 FROM two_factors WHERE user_id = $1`, [
        targetId,
      ]),
    ).toEqual([]);
    expect(await sessionUser(auth, session.jar.headers())).toBeNull();
    const [log] = await db.query(
      `SELECT actor_id, after FROM audit_logs WHERE action = 'identity.segundo_fator_redefinido' AND entity_id = $1`,
      [targetId],
    );
    expect(log).toMatchObject({
      actor_id: adminId,
      after: { twoFactorEnabled: false, reason },
    });
    // Sem 2FA ativo, não há o que redefinir
    await expect(
      reset("operador.2fa@exemplo.com", "chefe.2fa@exemplo.com"),
    ).rejects.toThrow("não tem 2FA");
  });

  it("--senha: quem perdeu tudo recebe o link de senha nova autorizado pelo ADMIN (AS6)", async () => {
    const adminId = await staffWithTwoFactor("chefe.senha@exemplo.com", [
      "CLIENTE",
      "ADMIN",
    ]);
    const targetId = await staffWithTwoFactor("arte.senha@exemplo.com", [
      "CLIENTE",
      "ADMIN",
    ]);
    const resetLinks = () =>
      mailer.sent.filter(
        (m) =>
          m.to === "arte.senha@exemplo.com" &&
          m.subject === "Redefinir a senha da Paster Stick",
      ).length;
    const reset = () =>
      db.transaction((manager) =>
        resetTwoFactor(manager, recordAuditLog, {
          email: "arte.senha@exemplo.com",
          adminEmail: "chefe.senha@exemplo.com",
          reason,
          passwordLink: true,
        }),
      );

    const { user } = await reset();
    expect(user).toEqual({ id: targetId, email: "arte.senha@exemplo.com" });
    // Equipe sem 2FA não recebe o link pelo "esqueci a senha"…
    await auth.api.requestPasswordReset({
      body: { email: "arte.senha@exemplo.com" },
    });
    expect(resetLinks()).toBe(0);
    // …só com a autorização do ADMIN
    await sendAuthorizedPasswordReset(auth, user);
    expect(resetLinks()).toBe(1);
    // A autorização acaba com o envio
    await auth.api.requestPasswordReset({
      body: { email: "arte.senha@exemplo.com" },
    });
    expect(resetLinks()).toBe(1);

    // Link vencido: o ADMIN autoriza outro, sem 2FA para tirar
    await reset();
    await sendAuthorizedPasswordReset(auth, user);
    expect(resetLinks()).toBe(2);

    const logs = await db.query(
      `SELECT action, actor_id, after FROM audit_logs WHERE entity_id = $1 ORDER BY at`,
      [targetId],
    );
    expect(logs).toMatchObject([
      {
        action: "identity.segundo_fator_redefinido",
        actor_id: adminId,
        after: { passwordLink: true, reason },
      },
      {
        action: "identity.link_de_senha_autorizado",
        actor_id: adminId,
        after: { reason },
      },
    ]);
  });
});
