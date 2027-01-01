import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/{unit,security}/**/*.test.ts"], fileParallelism: false, testTimeout: 30_000 },
  resolve: { alias: { "@": import.meta.dirname } },
});
