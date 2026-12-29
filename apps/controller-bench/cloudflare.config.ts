import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "controller-bench",
    compatibilityDate: "2026-12-29",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "src/server.ts",
    observability: {
      enabled: true,
    },
  },
});
