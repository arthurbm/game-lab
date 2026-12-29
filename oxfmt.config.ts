import { defineConfig } from "ultracite/bun";
import ultracite from "ultracite/oxfmt";

export default defineConfig({
  ...ultracite,
  // Vendored agent skills: skills-lock.json checks their hashes.
  ignorePatterns: [...ultracite.ignorePatterns, ".agents/**"],
  // One sentence per line in the glossary and docs is deliberate.
  proseWrap: "preserve",
  sortTailwindcss: {
    ...ultracite.sortTailwindcss,
    stylesheet: "packages/ui/src/styles/globals.css",
  },
});
