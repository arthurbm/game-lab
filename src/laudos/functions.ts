import { createServerFn } from "@tanstack/react-start"
import { getRequest } from "@tanstack/react-start/server"

import { hasLocalHost } from "@/controller/server/local-request"
import type { Laudo } from "@/diagnosis/contract"
import { parseLaudo, parseLaudoId } from "./parse-laudo"
import { readLaudo, readLaudos, writeLaudo } from "./storage"

/** Pedidos de outro site o próprio Start já recusa nas server functions. */
function assertLocal() {
  if (!hasLocalHost(getRequest()))
    throw new Error("Acesso só pela própria máquina.")
}

/** Grava em ./laudos/<id>.json. Uso: `await saveLaudo({ data: laudo })`. */
export const saveLaudo = createServerFn({ method: "POST" })
  .validator((input: Laudo) => parseLaudo(input))
  .handler(({ data }) => {
    assertLocal()
    return writeLaudo(data)
  })

/** Todos os laudos, do mais novo para o mais antigo. */
export const listLaudos = createServerFn({ method: "GET" }).handler(() => {
  assertLocal()
  return readLaudos()
})

/** null quando não existe. Uso: `await getLaudo({ data: id })`. */
export const getLaudo = createServerFn({ method: "GET" })
  .validator((id: string) => parseLaudoId(id))
  .handler(({ data }) => {
    assertLocal()
    return readLaudo(data)
  })
