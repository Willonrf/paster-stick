// Gera o arquivo de impressão e a imagem de vitrine das artes enviadas antes
// do editor de enquadramento (o recorte é o arquivo inteiro). Uso:
// npm run curation:derivados
import { deriveMissingArtworkFiles } from "@/modules/curation";
import { getDataSource } from "@/shared/db/data-source";

async function main() {
  const { pending, done } = await deriveMissingArtworkFiles((message) =>
    console.warn(message),
  );
  console.info(`Derivados gerados: ${done} de ${pending}.`);
  await (await getDataSource()).destroy();
  if (done < pending) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
