import { defineConfig } from "ultracite/bun";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import turborepo from "ultracite/oxlint/turborepo";

export default defineConfig({
  env: core.env,
  extends: [core, react, tanstack, turborepo],
  ignorePatterns: core.ignorePatterns,
});
