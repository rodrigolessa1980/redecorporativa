import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 30_000, expect: { timeout: 5_000 },
  use: { deviceScaleFactor: process.env.SHOTS ? 2 : 1, baseURL: "http://127.0.0.1:3000", locale: "pt-BR", timezoneId: "America/Sao_Paulo" },
  webServer: { command: "npx next start -H 127.0.0.1", url: "http://127.0.0.1:3000/entrar", reuseExistingServer: !process.env.CI },
});
