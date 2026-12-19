import { randomBytes, randomUUID } from "node:crypto";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import {
  PARTNERSHIP_TERMS_VERSION,
  canSubmitArtwork,
  completeArtistOnboarding,
  getArtistForAdmin,
  getArtistCommissions,
  getMyArtistProfile,
  listArtistsForAdmin,
  reencryptArtistSecrets,
  setArtistCommission,
  updateArtistProfile,
} from ".";

let db: DataSource;
const env = { ...process.env };

const artist = (roles: CurrentUser["roles"] = ["CLIENTE", "ARTISTA"]) => ({
  id: randomUUID(),
  email: "artista@exemplo.com",
  name: "Artista",
  roles,
  twoFactorEnabled: false,
  authenticatedAt: new Date(),
});

const onboarding = {
  displayName: "Ana Traço",
  document: "529.982.247-25",
  pixKeyType: "EMAIL" as const,
  pixKey: "ana@exemplo.com",
  acceptTerms: true,
};

const profile = {
  displayName: "Ana Traço",
  bio: "Desenho gatos.",
  avatarUrl: "https://exemplo.com/ana.png",
  instagram: "@ana.traco",
  tiktok: "",
  site: "",
};

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("cadastro do artista", () => {
  it("cria o perfil com o termo aceito e repasse cifrado", async () => {
    const user = artist();
    expect(await getMyArtistProfile(user)).toBeNull();

    const created = await completeArtistOnboarding(user, onboarding);
    expect(created).toMatchObject({
      userId: user.id,
      slug: expect.stringMatching(/^ana-traco(-\d+)?$/),
      displayName: "Ana Traço",
      commissionBps: 2000,
      status: "ATIVO",
      documentKind: "CPF",
      pixKeyType: "EMAIL",
      maskedDocument: "•••.•••.247-25",
      maskedPixKey: "a•••@exemplo.com",
      termsVersion: PARTNERSHIP_TERMS_VERSION,
      termsCurrent: true,
    });
    expect(created).not.toHaveProperty("documentEnc");
    expect(await getMyArtistProfile(user)).toEqual(created);

    // No banco só há o cifrado; na auditoria, só o mascarado
    const [row] = await db.query(
      `SELECT document_enc, pix_key_enc FROM artist_profiles WHERE user_id = $1`,
      [user.id],
    );
    expect(row.document_enc).toMatch(/^v1\./);
    expect(JSON.stringify(row)).not.toMatch(/52998224725|ana@exemplo/);
    const [log] = await db.query(
      `SELECT actor_id, after FROM audit_logs WHERE action = 'creator.cadastro_concluido' AND entity_id = $1`,
      [created.id],
    );
    expect(log.actor_id).toBe(user.id);
    expect(log.after).toMatchObject({
      document: "•••.•••.247-25",
      pixKey: "a•••@exemplo.com",
      termsVersion: PARTNERSHIP_TERMS_VERSION,
    });
    expect(JSON.stringify(log.after)).not.toMatch(/52998224725|ana@exemplo/);
  });

  it("trocar a chave Pix pede login recente", async () => {
    const user = artist();
    await completeArtistOnboarding(user, onboarding);
    const stale = {
      ...user,
      authenticatedAt: new Date(Date.now() - 16 * 60_000),
    };
    await expect(
      completeArtistOnboarding(stale, {
        ...onboarding,
        pixKey: "outra@exemplo.com",
      }),
    ).rejects.toMatchObject({ name: "ReauthenticationRequiredError" });
    expect(await getMyArtistProfile(user)).toMatchObject({
      maskedPixKey: "a•••@exemplo.com",
    });
  });

  it("troca os dados de repasse e registra antes e depois mascarados", async () => {
    const user = artist();
    const first = await completeArtistOnboarding(user, onboarding);
    const updated = await completeArtistOnboarding(user, {
      ...onboarding,
      displayName: "Outro Nome", // ignorado: o nome muda no perfil
      document: "11.222.333/0001-81",
      pixKeyType: "TELEFONE",
      pixKey: "(11) 91234-5678",
    });
    expect(updated).toMatchObject({
      id: first.id,
      slug: first.slug,
      displayName: "Ana Traço",
      documentKind: "CNPJ",
      maskedDocument: "••.•••.•••/0001-81",
      maskedPixKey: "(11) •••••-5678",
    });
    const [log] = await db.query(
      `SELECT before, after FROM audit_logs WHERE action = 'creator.dados_repasse_alterados' AND entity_id = $1`,
      [first.id],
    );
    expect(log.before).toMatchObject({ pixKey: "a•••@exemplo.com" });
    expect(log.after).toMatchObject({ pixKey: "(11) •••••-5678" });

    // Aviso ao artista (AS3): só a troca publica, e só com a chave mascarada
    const events = await db.query(
      `SELECT version, payload FROM outbox_events WHERE type = 'artista.dados_repasse_alterados' AND aggregate_id = $1`,
      [first.id],
    );
    expect(events).toEqual([
      {
        version: 1,
        payload: {
          artistId: first.id,
          userId: user.id,
          name: "Artista",
          email: "artista@exemplo.com",
          pixKeyType: "TELEFONE",
          pixKey: "(11) •••••-5678",
        },
      },
    ]);
  });

  it("só envia artes com cadastro feito, termo atual e perfil ativo", async () => {
    const user = artist();
    expect(await canSubmitArtwork(user)).toBe(false);
    await completeArtistOnboarding(user, onboarding);
    expect(await canSubmitArtwork(user)).toBe(true);
    await db.query(
      `UPDATE artist_profiles SET terms_version = '2000-01' WHERE user_id = $1`,
      [user.id],
    );
    expect(await canSubmitArtwork(user)).toBe(false);
    expect((await getMyArtistProfile(user))?.termsCurrent).toBe(false);
    await completeArtistOnboarding(user, onboarding);
    await db.query(
      `UPDATE artist_profiles SET status = 'SUSPENSO' WHERE user_id = $1`,
      [user.id],
    );
    expect(await canSubmitArtwork(user)).toBe(false);
  });

  it("dá slugs diferentes para nomes iguais", async () => {
    const a = await completeArtistOnboarding(artist(), {
      ...onboarding,
      displayName: "Zé Repetido",
    });
    const b = await completeArtistOnboarding(artist(), {
      ...onboarding,
      displayName: "Zé Repetido",
    });
    expect([a.slug, b.slug]).toEqual(["ze-repetido", "ze-repetido-2"]);
  });

  it("dois envios ao mesmo tempo criam um perfil só", async () => {
    const user = artist();
    const results = await Promise.allSettled([
      completeArtistOnboarding(user, onboarding),
      completeArtistOnboarding(user, onboarding),
    ]);
    expect(results.some((r) => r.status === "fulfilled")).toBe(true);
    for (const r of results) {
      if (r.status === "rejected") {
        expect(String(r.reason)).toContain("já foi enviado");
      }
    }
    const [{ count }] = await db.query(
      `SELECT count(*)::int AS count FROM artist_profiles WHERE user_id = $1`,
      [user.id],
    );
    expect(count).toBe(1);
  });

  it("exige o termo e dados válidos; nada é gravado", async () => {
    const user = artist();
    await expect(
      completeArtistOnboarding(user, { ...onboarding, acceptTerms: false }),
    ).rejects.toThrow("termo de parceria");
    await expect(
      completeArtistOnboarding(user, { ...onboarding, document: "123" }),
    ).rejects.toThrow("CPF (11 dígitos)");
    await expect(
      completeArtistOnboarding(user, { ...onboarding, pixKey: "não" }),
    ).rejects.toThrow("e-mail inválido");
    await expect(
      completeArtistOnboarding(user, { ...onboarding, displayName: "A" }),
    ).rejects.toThrow("2 a 60");
    expect(await getMyArtistProfile(user)).toBeNull();
  });

  it("só quem tem o papel ARTISTA", async () => {
    const customer = artist(["CLIENTE"]);
    await expect(getMyArtistProfile(customer)).rejects.toThrow("Acesso negado");
    await expect(
      completeArtistOnboarding(customer, onboarding),
    ).rejects.toThrow("Acesso negado");
    await expect(updateArtistProfile(customer, profile)).rejects.toThrow(
      "Acesso negado",
    );
  });

  it("cifrado copiado de outro artista não decifra", async () => {
    const a = artist();
    const b = artist();
    await completeArtistOnboarding(a, onboarding);
    await completeArtistOnboarding(b, {
      ...onboarding,
      document: "11.222.333/0001-81",
    });
    await db.query(
      `UPDATE artist_profiles SET document_enc = (SELECT document_enc FROM artist_profiles WHERE user_id = $1) WHERE user_id = $2`,
      [a.id, b.id],
    );
    await expect(getMyArtistProfile(b)).rejects.toThrow();
  });
});

describe("perfil público", () => {
  it("exige o cadastro e grava nome, bio, foto e redes", async () => {
    const user = artist();
    await expect(updateArtistProfile(user, profile)).rejects.toThrow(
      "Complete o cadastro",
    );
    const created = await completeArtistOnboarding(user, onboarding);
    await updateArtistProfile(user, {
      ...profile,
      displayName: "Ana T.",
      site: "https://ana.art",
    });
    expect(await getMyArtistProfile(user)).toMatchObject({
      slug: created.slug, // o endereço não muda ao renomear
      displayName: "Ana T.",
      bio: "Desenho gatos.",
      avatarUrl: "https://exemplo.com/ana.png",
      socialLinks: { instagram: "ana.traco", site: "https://ana.art/" },
    });
    await expect(
      updateArtistProfile(user, { ...profile, site: "http://ana.art" }),
    ).rejects.toThrow("https://");
  });
});

describe("administração dos artistas (/adm/artistas)", () => {
  const admin: CurrentUser = {
    id: randomUUID(),
    email: "admin@exemplo.com",
    name: "Admin",
    roles: ["ADMIN"],
    twoFactorEnabled: true,
    authenticatedAt: new Date(),
  };

  it("lista, mostra a chave Pix com auditoria e muda a comissão", async () => {
    const user = artist();
    const created = await completeArtistOnboarding(user, onboarding);
    const listed = await listArtistsForAdmin(admin);
    expect(listed.find((a) => a.userId === user.id)).not.toHaveProperty(
      "pixKeyEnc",
    );

    expect(await getArtistForAdmin(admin, user.id)).toMatchObject({
      maskedPixKey: "a•••@exemplo.com",
      pixKey: null,
    });
    const revealed = await getArtistForAdmin(admin, user.id, true);
    expect(revealed?.pixKey).toBe("ana@exemplo.com");
    const audit = async (action: string) =>
      db.query(
        `SELECT actor_id, before, after FROM audit_logs WHERE action = $1 AND entity_id = $2`,
        [action, created.id],
      );
    expect(await audit("creator.chave_pix_consultada")).toEqual([
      expect.objectContaining({ actor_id: admin.id }),
    ]);
    expect(await getArtistForAdmin(admin, randomUUID(), true)).toBeNull();

    await setArtistCommission(admin, user.id, 1750);
    await setArtistCommission(admin, user.id, 1750); // sem mudança, sem log
    expect((await getArtistCommissions([user.id])).get(user.id)).toBe(1750);
    expect(await audit("creator.comissao_alterada")).toEqual([
      expect.objectContaining({
        before: { commissionBps: 2000 },
        after: { commissionBps: 1750 },
      }),
    ]);
    await expect(setArtistCommission(admin, user.id, 10_001)).rejects.toThrow(
      "0% a 100%",
    );
    await expect(
      setArtistCommission(admin, randomUUID(), 1000),
    ).rejects.toThrow("não encontrado");
    await expect(
      setArtistCommission(
        { ...admin, authenticatedAt: new Date(Date.now() - 16 * 60_000) },
        user.id,
        1000,
      ),
    ).rejects.toMatchObject({ name: "ReauthenticationRequiredError" });
  });

  it("só ADMIN com 2FA", async () => {
    const operador = { ...admin, roles: ["OPERADOR_PRODUCAO" as const] };
    await expect(listArtistsForAdmin(operador)).rejects.toThrow("forbidden");
    await expect(
      getArtistForAdmin(artist(), randomUUID(), true),
    ).rejects.toThrow("forbidden");
    await expect(
      setArtistCommission({ ...admin, twoFactorEnabled: false }, admin.id, 1),
    ).rejects.toThrow("two-factor");
  });
});

describe("troca da DATA_ENCRYPTION_KEY", () => {
  const original = {
    key: process.env.DATA_ENCRYPTION_KEY,
    previous: process.env.DATA_ENCRYPTION_KEY_PREVIOUS,
  };
  const useKeys = (key?: string, previous?: string) => {
    process.env.DATA_ENCRYPTION_KEY = key;
    if (previous) process.env.DATA_ENCRYPTION_KEY_PREVIOUS = previous;
    else delete process.env.DATA_ENCRYPTION_KEY_PREVIOUS;
  };
  afterAll(() => useKeys(original.key, original.previous));

  // O schema tem artistas de outros testes, cifrados com outra chave: as
  // contagens gerais incluem esses; o teste confere a linha que criou
  const secretsOf = async (id: string) =>
    (
      await db.query(
        `SELECT document_enc, pix_key_enc FROM artist_profiles WHERE id = $1`,
        [id],
      )
    )[0] as { document_enc: string; pix_key_enc: string };

  it("recifra documento e Pix com a chave nova, sem perder o dado", async () => {
    const oldKey = randomBytes(32).toString("base64");
    const newKey = randomBytes(32).toString("base64");
    useKeys(oldKey);
    const user = artist();
    const created = await completeArtistOnboarding(user, {
      ...onboarding,
      displayName: "Rui Rotação",
    });

    // Chave nova com a antiga ao lado: tudo continua legível
    useKeys(newKey, oldKey);
    expect(await getMyArtistProfile(user)).toMatchObject({
      maskedDocument: created.maskedDocument,
      maskedPixKey: created.maskedPixKey,
    });

    // Simulação conta e não grava
    const before = await secretsOf(created.id);
    const dry = await reencryptArtistSecrets({ dryRun: true });
    for (const report of dry) {
      expect(report.rotated).toBeGreaterThanOrEqual(1);
      expect(report.failed).not.toContain(created.id);
    }
    expect(await secretsOf(created.id)).toEqual(before);

    // Aplicado: a linha muda; rodar de novo não mexe mais nela
    await reencryptArtistSecrets({ dryRun: false });
    const after = await secretsOf(created.id);
    expect(after.document_enc).not.toBe(before.document_enc);
    expect(after.pix_key_enc).not.toBe(before.pix_key_enc);
    await reencryptArtistSecrets({ dryRun: false });
    expect(await secretsOf(created.id)).toEqual(after);

    // Sem a antiga, o perfil continua legível
    useKeys(newKey);
    expect(await getMyArtistProfile(user)).toMatchObject({
      maskedDocument: "•••.•••.247-25",
      maskedPixKey: "a•••@exemplo.com",
    });
  });

  it("valor que nenhuma chave abre vira falha, com o id e sem o dado", async () => {
    const strayKey = randomBytes(32).toString("base64");
    useKeys(strayKey);
    const created = await completeArtistOnboarding(artist(), {
      ...onboarding,
      displayName: "Lia Perdida",
    });
    useKeys(randomBytes(32).toString("base64"));
    const reports = await reencryptArtistSecrets({ dryRun: false });
    for (const report of reports) expect(report.failed).toContain(created.id);
    expect(JSON.stringify(reports)).not.toMatch(/52998224725|ana@exemplo/);
    // O valor ilegível não foi tocado
    expect((await secretsOf(created.id)).document_enc).toMatch(/^v1\./);
  });
});
