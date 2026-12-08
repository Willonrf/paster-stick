import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const modules = readdirSync("src/modules");

describe("registro de entidades", () => {
  // Módulos importam o DataSource, e o DataSource importa as entidades dos
  // módulos. Carregar qualquer módulo primeiro (como o worker e os scripts
  // fazem, em Node puro) não pode quebrar por import circular.
  it.each(modules)(
    "carrega @/modules/%s primeiro, sem import circular",
    (name) => {
      const output = execFileSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "-e",
          `require("@/modules/${name}");` +
            `const { entities } = require("@/shared/db/entities");` +
            `console.log(entities().length);`,
        ],
        { encoding: "utf8", env: { ...process.env, NODE_ENV: "test" } },
      );
      expect(Number(output.trim())).toBeGreaterThan(0);
    },
    30_000,
  );

  // Em ESM (como no bundle do Next.js) um ciclo não devolve `undefined`: ler
  // a exportação de outro módulo durante a carga lança ReferenceError. Por
  // isso as APIs de outros módulos são passadas embrulhadas em função.
  it.each(modules)(
    "carrega @/modules/%s primeiro em ESM, sem ler exportação antes da hora",
    (name) => {
      const output = execFileSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "--input-type=module",
          "-e",
          `await import("@/modules/${name}"); console.log("ok");`,
        ],
        { encoding: "utf8", env: { ...process.env, NODE_ENV: "test" } },
      );
      expect(output.trim()).toBe("ok");
    },
    30_000,
  );
});
