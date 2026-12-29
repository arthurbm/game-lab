import { mkdir, readFile, readdir, writeFile } from "node:fs/promises"
import { join, resolve } from "node:path"

import type { Laudo } from "@/diagnosis/contract"
import { parseLaudo, parseLaudoId } from "./parse-laudo"

const DEFAULT_FOLDER = resolve(process.cwd(), "laudos")

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && "code" in error && error.code === code

/** Um laudo é o registro de uma data: gravar por cima é recusado. */
export async function writeLaudo(
  input: unknown,
  folder = DEFAULT_FOLDER
): Promise<{ id: string }> {
  const laudo = parseLaudo(input)
  const path = join(folder, `${laudo.id}.json`)
  const content = `${JSON.stringify(laudo, null, 2)}\n`
  await mkdir(folder, { recursive: true })
  try {
    await writeFile(path, content, { flag: "wx" })
  } catch (error) {
    if (!hasCode(error, "EEXIST")) throw error
    // Salvar duas vezes o mesmo laudo é inofensivo.
    if ((await readFile(path, "utf8")) !== content)
      throw new Error(`Já existe outro laudo com o id ${laudo.id}.`)
  }
  return { id: laudo.id }
}

export async function readLaudo(
  id: unknown,
  folder = DEFAULT_FOLDER
): Promise<Laudo | null> {
  const path = join(folder, `${parseLaudoId(id)}.json`)
  try {
    return parseLaudo(JSON.parse(await readFile(path, "utf8")))
  } catch (error) {
    if (hasCode(error, "ENOENT")) return null
    throw error
  }
}

/** Do mais novo para o mais antigo. Um arquivo ilegível é pulado, com aviso. */
export async function readLaudos(
  folder = DEFAULT_FOLDER
): Promise<Array<Laudo>> {
  let names: Array<string>
  try {
    names = await readdir(folder)
  } catch (error) {
    if (hasCode(error, "ENOENT")) return []
    throw error
  }
  const laudos = await Promise.all(
    names
      .filter((name) => name.endsWith(".json"))
      .map(async (name) => {
        try {
          return await readLaudo(name.slice(0, -".json".length), folder)
        } catch {
          console.warn(`[laudos] arquivo ignorado: ${name}`)
          return null
        }
      })
  )
  return laudos
    .filter((laudo) => laudo !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}
