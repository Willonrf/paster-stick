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
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // No CI roda o build de produção (gerado antes pelo workflow)
    command: isCI ? "npm start" : "npm run dev",
    url: `http://localhost:${port}`,
    reuseExistingServer: !isCI,
    timeout: 120_000,
  },
});
