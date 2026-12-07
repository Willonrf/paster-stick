import type { DataSource } from "typeorm";
import { createDataSource } from "./data-source";

export type DeployMigrationPlan =
  { run: true; url: string } | { run: false; reason: string };

/**
 * Migrações no build da Vercel: rodam quando MIGRATION_DATABASE_URL existe no
 * ambiente do deploy (escopo da variável no painel decide Production/Preview).
 * Em produção a variável é obrigatória: sem ela o build falha antes de publicar
 * código que espera um schema que o banco não tem.
 */
export function deployMigrationPlan(
  env: Record<string, string | undefined> = process.env,
): DeployMigrationPlan {
  const url = env.MIGRATION_DATABASE_URL?.trim();
  if (url) return { run: true, url };
  if (env.VERCEL_ENV === "production") {
    throw new Error(
      "MIGRATION_DATABASE_URL não definida no ambiente Production da Vercel",
    );
  }
  return {
    run: false,
    reason: "MIGRATION_DATABASE_URL não definida; migrações puladas",
  };
}

/** Aplica as migrações pendentes numa transação só; devolve os nomes aplicados. */
export async function runDeployMigrations(
  url: string,
  create: (url: string) => DataSource = createDataSource,
): Promise<string[]> {
  const dataSource = await create(url).initialize();
  try {
    const applied = await dataSource.runMigrations({ transaction: "all" });
    return applied.map((migration) => migration.name);
  } finally {
    await dataSource.destroy();
  }
}
