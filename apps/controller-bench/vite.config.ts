import { cloudflare } from "@cloudflare/vite-plugin";
import { paraglideVitePlugin } from "@inlang/paraglide-js";
import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig } from "vite";

import { paraglideOptions } from "./paraglide.config";

export default defineConfig(({ command }) => ({
  plugins: [
    devtools(),
    paraglideVitePlugin(paraglideOptions),
    tailwindcss(),
    // Development stays on Bun: the Linux reader needs bun:ffi, which the
    // Workers runtime does not have.
    command === "build" && cloudflare({ viteEnvironment: { name: "ssr" } }),
    tanstackStart(),
    viteReact(),
  ],
  resolve: { tsconfigPaths: true },
}));
