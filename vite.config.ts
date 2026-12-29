import { fileURLToPath } from "node:url"

import { defineConfig } from "vite"
import { devtools } from "@tanstack/devtools-vite"
import { tanstackStart } from "@tanstack/react-start/plugin/vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  // Salvar um laudo não é mudança de código: não recarrega a página.
  // Caminho absoluto, para não pegar também src/laudos.
  server: {
    watch: {
      ignored: [fileURLToPath(new URL("./laudos/**", import.meta.url))],
    },
  },
  plugins: [devtools(), tailwindcss(), tanstackStart(), viteReact()],
})

export default config
