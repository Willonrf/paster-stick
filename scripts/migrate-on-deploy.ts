// Passo de build da Vercel (script vercel-build): aplica as migrações antes do next build.
import {
  deployMigrationPlan,
  runDeployMigrations,
} from "../src/shared/db/deploy-migrations";

async function main() {
  const plan = deployMigrationPlan();
  if (!plan.run) {
    console.log(`[migrações] ${plan.reason}`);
    return;
  }
  const applied = await runDeployMigrations(plan.url);
  console.log(
    applied.length
      ? `[migrações] aplicadas: ${applied.join(", ")}`
      : "[migrações] nenhuma pendente",
  );
}

main().catch((error: unknown) => {
  console.error("[migrações] falharam:", error);
  process.exit(1);
});
