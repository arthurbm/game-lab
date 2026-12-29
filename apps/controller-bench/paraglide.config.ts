/** Shared by the Vite plugin and scripts/generate.ts. English has no prefix. */
export const paraglideOptions = {
  emitTsDeclarations: true,
  outdir: "./src/paraglide",
  // The same files everywhere: tests and type checking read what Vite reads.
  outputStructure: "message-modules" as const,
  project: "./project.inlang",
  strategy: ["url", "baseLocale"] as ["url", "baseLocale"],
  urlPatterns: [
    {
      localized: [
        ["pt-BR", "/pt-br/:path(.*)?"],
        ["en", "/:path(.*)?"],
      ] as [string, string][],
      pattern: "/:path(.*)?",
    },
  ],
};
