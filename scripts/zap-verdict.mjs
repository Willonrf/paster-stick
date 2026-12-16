// Veredito do ZAP ativo (.github/workflows/zap-ativo.yml): reprova alerta de
// risco médio ou alto que não esteja aceito (IGNORE) em .zap/rules.tsv.
// Uso: node scripts/zap-verdict.mjs <relatorio.json> <rules.tsv>
import { readFileSync } from "node:fs";

const [reportPath, rulesPath] = process.argv.slice(2);
const accepted = new Set(
  readFileSync(rulesPath, "utf8")
    .split("\n")
    .filter((line) => /^\d+\tIGNORE/.test(line))
    .map((line) => line.split("\t")[0]),
);
const RISK = { 0: "informativo", 1: "baixo", 2: "médio", 3: "alto" };

const alerts = JSON.parse(readFileSync(reportPath, "utf8")).site.flatMap(
  (site) => site.alerts,
);
const blocking = [];
for (const alert of alerts) {
  const risk = Number(alert.riskcode);
  const status = accepted.has(alert.pluginid)
    ? "aceito"
    : risk >= 2
      ? "REPROVA"
      : "aviso";
  console.info(
    `[${status}] ${alert.pluginid} ${alert.alert} (risco ${RISK[risk]}, ${alert.count ?? alert.instances.length} ocorrências)`,
  );
  if (status === "REPROVA") blocking.push(alert);
}
if (blocking.length > 0) {
  console.error(
    `${blocking.length} alerta(s) de risco médio ou alto sem aceite: corrija ou registre o motivo em .zap/rules.tsv.`,
  );
  process.exit(1);
}
console.info("Sem alerta de risco médio ou alto em aberto.");
