import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export default defineConfig({
  test: {
    include: ["lib/**/*.test.ts"],
  },
  resolve: { alias: { "@": resolve(fileURLToPath(new URL(".", import.meta.url))) } },
});
