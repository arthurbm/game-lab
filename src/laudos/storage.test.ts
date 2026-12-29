/// <reference types="bun" />
import { afterEach, beforeEach, expect, test } from "bun:test"
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { engine } from "@/diagnosis/engine"
import { readLaudo, readLaudos, writeLaudo } from "./storage"

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "laudos-"))
})
afterEach(() => rm(folder, { recursive: true }))

const laudo = (second: number) =>
  engine.buildLaudo(
    engine.createSession(),
    {
      name: "Wireless Controller",
      hardwareVersion: "0xb408",
      firmwareVersion: null,
      connection: "usb",
      battery: { level: 0.5, charging: true },
    },
    new Date(2026, 11, 28, 18, 15, second)
  )

test("grava, lê e lista do mais novo para o mais antigo", async () => {
  const [older, newer] = [laudo(1), laudo(2)]
  expect(await writeLaudo(older, folder)).toEqual({ id: older.id })
  await writeLaudo(newer, folder)
  await writeFile(join(folder, "lixo.json"), "{")
  expect(await readLaudo(older.id, folder)).toEqual(older)
  expect(await readLaudos(folder)).toEqual([newer, older])
})

test("pasta ou laudo ausente não é erro", async () => {
  expect(await readLaudos(join(folder, "nada"))).toEqual([])
  expect(await readLaudo("2026-01-01-000000", folder)).toBeNull()
})

test("recusa id que sai da pasta", async () => {
  const ids = [
    "../segredo",
    "2026-12-28-181530/../../x",
    "2026-12-28-181530\n",
    "2026-12-28-181530.json",
    "",
    null,
  ]
  for (const id of ids) {
    expect(readLaudo(id, folder)).rejects.toThrow("Laudo inválido: id")
    expect(writeLaudo({ ...laudo(1), id }, folder)).rejects.toThrow("id")
  }
  expect(await readdir(folder)).toEqual([])
})

test("o endereço do controle não chega ao disco", async () => {
  const base = laudo(1)
  const leaky = {
    ...base,
    serial: "a1:b2:c3:d4:e5:f6",
    controller: {
      ...base.controller,
      name: "Controle A1:B2:C3:D4:E5:F6",
      uniq: "a1b2c3d4e5f6",
    },
  }
  await writeLaudo(leaky, folder)
  const saved = await readFile(join(folder, `${base.id}.json`), "utf8")
  expect(saved).not.toMatch(/a1:?b2:?c3/i)
  expect(saved).toContain("[removido]")
})

test("repetir o mesmo laudo é inofensivo, sobrescrever é recusado", async () => {
  const base = laudo(1)
  await writeLaudo(base, folder)
  await writeLaudo(base, folder)
  const other = { ...base, opinion: { ...base.opinion, headline: "Outro" } }
  expect(writeLaudo(other, folder)).rejects.toThrow("Já existe")
})

test("recusa laudo incompleto", () => {
  expect(writeLaudo({ schema: 1 }, folder)).rejects.toThrow("Laudo inválido")
})
