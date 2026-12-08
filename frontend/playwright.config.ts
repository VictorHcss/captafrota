import { defineConfig, devices } from "@playwright/test";

/**
 * Testes de ponta a ponta (E2E): um navegador real usando o sistema de verdade.
 *
 * Pré-requisitos (ver docs/GUIA-DESENVOLVIMENTO.md):
 *   1. banco, API (porta 8000) e frontend (porta 3000) rodando;
 *   2. dados de demonstração carregados:  python -m app.cli seed-demo --reset
 *
 * Rodar:  npm run test:e2e        (relatório: npx playwright show-report)
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1, // os testes compartilham a mesma organização de demonstração
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
