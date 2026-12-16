// Tira o 2FA de quem perdeu o autenticador e os códigos de recuperação.
// Uso: npm run identity:reset-2fa -- <email> --por <email-do-admin> --motivo "<como a identidade foi conferida>"
// Roteiro em docs/operacao.md (recuperação de acesso da equipe).
import { getDataSource } from "@/shared/db/data-source";
import { resetTwoFactorByEmail } from "@/modules/identity";

function option(args: string[], name: string) {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const [email] = args;
  const adminEmail = option(args, "--por");
  const reason = option(args, "--motivo");
  if (!email || email.startsWith("--") || !adminEmail || !reason) {
    console.error(
      'Uso: npm run identity:reset-2fa -- <email> --por <email-do-admin> --motivo "<motivo>"',
    );
    process.exit(1);
  }
  const { sessionsRevoked } = await resetTwoFactorByEmail({
    email,
    adminEmail,
    reason,
  });
  console.info(
    `2FA removido de ${email} (${sessionsRevoked} sessões encerradas). Na próxima entrada no /adm, o 2FA é ativado de novo.`,
  );
  await (await getDataSource()).destroy();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
