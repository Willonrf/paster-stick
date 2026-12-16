// Veredito do ZAP ativo (.github/workflows/zap-ativo.yml): reprova alerta de
// risco médio ou alto que não esteja aceito. Dois tipos de aceite:
// - <rules.tsv>: o plugin inteiro (IGNORE), como no baseline;
// - <aceites.tsv>: só as ocorrências de um método e caminho (regex), para
//   falso positivo localizado sem cegar o plugin no resto do site. Ocorrência
//   fora do escopo continua reprovando.
// Uso: node scripts/zap-verdict.mjs <relatorio.json> <rules.tsv> [aceites.tsv]
import { readFileSync } from "node:fs";

const [reportPath, rulesPath, scopedPath] = process.argv.slice(2);
const lines = (path) =>
  readFileSync(path, "utf8")
    .split("\n")
    .map((line) => line.replace(/\r$/, ""))
    .filter((line) => line && !line.startsWith("#"));

const accepted = new Set(
  lines(rulesPath)
    .filter((line) => /^\d+\tIGNORE/.test(line))
    .map((line) => line.split("\t")[0]),
);
const scoped = scopedPath
  ? lines(scopedPath).map((line) => {
      const [pluginid, method, path] = line.split("\t");
      return { pluginid, method, path: new RegExp(path) };
    })
  : [];
const inScope = (alert, instance) =>
  scoped.some(
    (rule) =>
      rule.pluginid === alert.pluginid &&
      rule.method === instance.method &&
      rule.path.test(new URL(instance.uri).pathname),
  );

const RISK = { 0: "informativo", 1: "baixo", 2: "médio", 3: "alto" };
const alerts = JSON.parse(readFileSync(reportPath, "utf8")).site.flatMap(
  (site) => site.alerts,
);
const blocking = [];
for (const alert of alerts) {
  const risk = Number(alert.riskcode);
  const open = alert.instances.filter((i) => !inScope(alert, i));
  const status = accepted.has(alert.pluginid)
    ? "aceito"
    : open.length === 0
      ? "aceito no escopo"
      : risk >= 2
        ? "REPROVA"
        : "aviso";
  console.info(
    `[${status}] ${alert.pluginid} ${alert.alert} (risco ${RISK[risk]}, ${alert.instances.length} ocorrências)`,
  );
  if (status === "REPROVA") {
    blocking.push(alert);
    for (const i of open.slice(0, 5)) {
      console.info(`    ${i.method} ${i.uri} [${i.param}]`);
    }
  }
}
if (blocking.length > 0) {
  console.error(
    `${blocking.length} alerta(s) de risco médio ou alto sem aceite: corrija ou registre o motivo em .zap/rules.tsv ou .zap/aceites-ativo.tsv.`,
  );
  process.exit(1);
}
console.info("Sem alerta de risco médio ou alto em aberto.");
