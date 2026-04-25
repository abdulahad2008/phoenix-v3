import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@phoenix/runtime": path.resolve(__dirname, "../packages/runtime/src/index.ts"),
      "@phoenix/observability": path.resolve(__dirname, "../packages/observability/src/index.ts"),
      "@phoenix/contracts": path.resolve(__dirname, "../packages/contracts/src/index.ts"),
    },
  },
  test: {
    globals: false,
  },
});
