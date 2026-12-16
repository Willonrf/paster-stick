import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";
import boundaries from "eslint-plugin-boundaries";

const sameModule = { module: "{{ from.element.captured.module }}" };

// Fronteiras do monolito modular (ver "Arquitetura" no AGENTS.md)
const architecture = {
  files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}", "worker/**/*.ts"],
  plugins: { boundaries },
  settings: {
    "import/resolver": { typescript: { alwaysTryTypes: true } },
    "boundaries/elements": [
      { type: "app", pattern: "app", partialMatch: false },
      { type: "worker", pattern: "worker", partialMatch: false },
      {
        type: "module",
        pattern: "src/modules/*",
        capture: ["module"],
        partialMatch: false,
      },
      { type: "shared", pattern: "src/shared", partialMatch: false },
    ],
    "boundaries/files": [
      { pattern: "src/modules/*/index.ts", category: "public-api" },
      { pattern: "src/modules/*/domain/**", category: "domain" },
      { pattern: "src/modules/*/application/**", category: "application" },
      { pattern: "src/modules/*/infra/**", category: "infra" },
      { pattern: "**/*.test.{ts,tsx}", category: "test" },
      // Ponto de composição: registra os EntitySchemas de todos os módulos
      { pattern: "src/shared/db/entities.ts", category: "composition" },
    ],
  },
  rules: {
    "boundaries/dependencies": [
      2,
      {
        default: "disallow",
        checkInternals: true,
        checkAllOrigins: true,
        policies: [
          // Pacotes externos e do Node: liberados, exceto no domínio (abaixo)
          { allow: { to: { module: { origin: ["external", "core"] } } } },
          // Todos podem usar src/shared
          { allow: { to: { element: { type: "shared" } } } },
          // Dentro de app/ e de worker/ os imports são livres
          {
            from: { element: { type: ["app", "worker"] } },
            allow: { to: { element: { type: "{{ from.element.type }}" } } },
          },
          // Entre módulos e a partir de app/ e worker/: só a API pública
          {
            from: { element: { type: ["app", "worker", "module"] } },
            allow: {
              to: {
                element: { type: "module" },
                file: { categories: "public-api" },
              },
            },
          },
          // O registro de entidades pode ler a API pública dos módulos
          {
            from: { file: { categories: "composition" } },
            allow: {
              to: {
                element: { type: "module" },
                file: { categories: "public-api" },
              },
            },
          },
          // Dentro do próprio módulo
          {
            from: { element: { type: "module" } },
            allow: {
              to: { element: { type: "module", captured: sameModule } },
            },
          },
          // Domínio: TypeScript puro, sem pacotes externos, application ou infra
          {
            from: {
              element: { type: "module" },
              file: {
                categories: { allOf: ["domain"], noneOf: ["test"] },
              },
            },
            disallow: [
              { to: { module: { origin: ["external", "core"] } } },
              { to: { file: { categories: ["application", "infra"] } } },
            ],
            message:
              "O domínio é TypeScript puro: não importa pacotes externos, application nem infra",
          },
          // Application não depende de infra (use portas)
          {
            from: {
              file: {
                categories: { allOf: ["application"], noneOf: ["test"] },
              },
            },
            disallow: { to: { file: { categories: "infra" } } },
            message: "A camada application depende de portas, não de infra",
          },
        ],
      },
    ],
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  architecture,
  // E2E: o `test` vem de tests/e2e/support/test.ts, que reprova violação de CSP
  {
    files: ["tests/e2e/**/*.spec.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              importNames: ["test", "expect"],
              message:
                "Importe de ./support/test (confere a CSP em todo teste).",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
