// Mostra o SQL que falta no banco para o schema atual do Better Auth.
// Uso: npm run auth:schema  →  copie o SQL para uma migração TypeORM.
import { getMigrations } from "better-auth/db/migration";
import { authOptions } from "@/modules/identity/infra/auth";
import { consoleMailer } from "@/shared/mail";

async function main() {
  const options = authOptions({
    databaseUrl: process.env.DATABASE_URL ?? "",
    secret: "somente-para-gerar-schema-000000000000",
    baseURL: "http://localhost:3000",
    mailer: consoleMailer,
  });
  const { compileMigrations } = await getMigrations(options);
  const sql = await compileMigrations();
  const pending = sql.replace(/;\s*$/, "").trim();
  console.log(pending ? sql : "-- schema do Better Auth já está em dia");
  await options.database.end();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
