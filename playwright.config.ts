import { defineConfig, devices } from "@playwright/test";

// Mesmo .env do Next.js, para os testes acessarem o banco (ex.: conceder papéis)
try {
  process.loadEnvFile(".env");
} catch {
  // no CI as variáveis vêm do workflow
}

const port = 3000;
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
    // Sem animações: o axe mede o contraste no meio da transição do hover
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      // No CI roda o build de produção (gerado antes pelo workflow)
      command: isCI ? "npm start" : "npm run dev",
      url: `http://localhost:${port}`,
      reuseExistingServer: !isCI,
      timeout: 120_000,
    },
    {
      // Worker da fila: confirma o pedido pago e envia os e-mails
      command: "npm run worker",
      url: "http://localhost:3099/health",
      reuseExistingServer: !isCI,
      timeout: 60_000,
      env: { WORKER_HEALTH_PORT: "3099", WORKER_IDLE_MS: "200" },
    },
  ],
});
