// Concede papéis a um usuário já cadastrado (ex.: o primeiro ADMIN).
// Uso: npm run identity:grant -- email@exemplo.com ADMIN [OPERADOR_PRODUCAO ...]
import { getDataSource } from "@/shared/db/data-source";
import { grantRolesByEmail, ROLES, type Role } from "@/modules/identity";

async function main() {
  const [email, ...roles] = process.argv.slice(2);
  const invalid = roles.filter((r) => !ROLES.includes(r as Role));
  if (!email || roles.length === 0 || invalid.length > 0) {
    console.error(
      `Uso: npm run identity:grant -- <email> <${ROLES.join("|")}>...`,
    );
    process.exit(1);
  }
  await grantRolesByEmail(email, roles as Role[]);
  console.info(`Papéis concedidos a ${email}: ${roles.join(", ")}`);
  await (await getDataSource()).destroy();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
