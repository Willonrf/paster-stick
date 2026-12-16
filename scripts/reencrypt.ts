// Recifra os dados sensíveis com a DATA_ENCRYPTION_KEY atual, na troca da
// chave (roteiro em docs/operacao.md). Sem --aplicar só simula e conta.
// Uso: npm run crypto:reencrypt [-- --aplicar]
import { reencryptArtistSecrets } from "@/modules/creator";
import { reencryptBuyerDocuments } from "@/modules/ordering";
import { getDataSource } from "@/shared/db/data-source";

async function main() {
  const apply = process.argv.includes("--aplicar");
  if (!process.env.DATA_ENCRYPTION_KEY) {
    throw new Error("DATA_ENCRYPTION_KEY não definida (a chave nova).");
  }
  if (!process.env.DATA_ENCRYPTION_KEY_PREVIOUS) {
    console.warn(
      "DATA_ENCRYPTION_KEY_PREVIOUS vazia: só confere que tudo está na chave atual.",
    );
  }
  const options = { dryRun: !apply };
  const reports = [
    ...(await reencryptArtistSecrets(options)),
    ...(await reencryptBuyerDocuments(options)),
  ];
  for (const r of reports) {
    console.info(
      `${r.table}.${r.column}: ${r.total} cifrados, ${r.current} já na chave atual, ` +
        `${r.rotated} ${apply ? "recifrados" : "a recifrar"}, ${r.failed.length} com falha`,
    );
    if (r.failed.length > 0)
      console.error(`  ids com falha: ${r.failed.join(", ")}`);
  }
  const failed = reports.some((r) => r.failed.length > 0);
  if (!apply)
    console.info(
      "Simulação. Para gravar: npm run crypto:reencrypt -- --aplicar",
    );
  else if (!failed) {
    console.info(
      "Pronto. Rode de novo sem --aplicar: tudo deve estar na chave atual. Depois tire a DATA_ENCRYPTION_KEY_PREVIOUS.",
    );
  }
  await (await getDataSource()).destroy();
  if (failed) process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
