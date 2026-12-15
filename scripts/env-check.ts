// Confere as variáveis de produção antes do deploy, sem rede.
// Uso: npm run env:check -- web|worker
// Com um arquivo baixado (ex.: vercel env pull .env.production):
//   node --env-file=.env.production --import tsx scripts/env-check.ts web
import { checkEnvironment, type EnvTarget } from "../src/shared/env-check";

const target = process.argv[2] as EnvTarget | undefined;
if (target !== "web" && target !== "worker") {
  process.stderr.write("Uso: npm run env:check -- web|worker\n");
  process.exit(2);
}
const { errors, warnings } = checkEnvironment(process.env, target);
const label = target === "web" ? "site (Vercel)" : "worker (Render)";
const out = [`Ambiente de produção do ${label}:`];
for (const e of errors) out.push(`  ✗ ${e}`);
for (const w of warnings) out.push(`  ! ${w}`);
if (errors.length === 0)
  out.push(
    `  ✓ nada impede o deploy${warnings.length ? " (veja os avisos)" : ""}.`,
  );
process.stdout.write(`${out.join("\n")}\n`);
process.exit(errors.length ? 1 : 0);
