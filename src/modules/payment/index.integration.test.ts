import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { getInstallmentSettings, updateInstallmentSettings } from ".";

let db: DataSource;
const env = { ...process.env };

const admin: CurrentUser = {
  id: "admin-pagamentos",
  email: "adm@exemplo.com",
  name: "Admin",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
};

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("parcelamento no /adm", () => {
  it("começa em 3 vezes sem mínimo, grava a regra e audita", async () => {
    expect(await getInstallmentSettings()).toEqual({
      maxInstallments: 3,
      minInstallmentCents: null,
    });
    await updateInstallmentSettings(admin, {
      maxInstallments: 6,
      minInstallmentCents: 2000,
    });
    expect(await getInstallmentSettings()).toEqual({
      maxInstallments: 6,
      minInstallmentCents: 2000,
    });
    await updateInstallmentSettings(admin, {
      maxInstallments: 1,
      minInstallmentCents: null,
    });
    const audit: { before: object; after: object }[] = await db.query(
      `SELECT before, after FROM audit_logs
       WHERE action = 'payment.parcelamento_alterado' ORDER BY at`,
    );
    expect(audit.map((a) => a.after)).toEqual([
      { maxInstallments: 6, minInstallmentCents: 2000 },
      { maxInstallments: 1, minInstallmentCents: null },
    ]);
    // A tabela também se protege: uma linha só, de 1 a 12 vezes
    await expect(
      db.query(
        `INSERT INTO payment_settings (id, max_installments) VALUES (2, 3)`,
      ),
    ).rejects.toThrow();
    await expect(
      db.query(`UPDATE payment_settings SET max_installments = 13`),
    ).rejects.toThrow();
  });
});
