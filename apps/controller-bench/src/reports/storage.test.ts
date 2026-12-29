/// <reference types="bun" />
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { FULL_DUALSHOCK4 } from "@lab/controller/contract";

import { engine } from "@/diagnosis/engine";

import { readReport, readReports, writeReport } from "./storage";

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "laudos-"));
});
afterEach(() => rm(folder, { recursive: true }));

const report = (second: number) =>
  engine.buildReport(
    engine.createSession(),
    {
      name: "Wireless Controller",
      hardwareVersion: "0xb408",
      firmwareVersion: null,
      connection: "usb",
      model: "dualshock4",
      source: "linux",
      capabilities: FULL_DUALSHOCK4,
      battery: { level: 0.5, charging: true },
    },
    new Date(2026, 11, 28, 18, 15, second)
  );

test("grava, lê e lista do mais novo para o mais antigo", async () => {
  const [older, newer] = [report(1), report(2)];
  expect(await writeReport(older, folder)).toEqual({ id: older.id });
  await writeReport(newer, folder);
  await writeFile(join(folder, "lixo.json"), "{");
  expect(await readReport(older.id, folder)).toEqual(older);
  expect(await readReports(folder)).toEqual([newer, older]);
});

test("pasta ou laudo ausente não é erro", async () => {
  expect(await readReports(join(folder, "nada"))).toEqual([]);
  expect(await readReport("2026-01-01-000000", folder)).toBeNull();
});

test("recusa id que sai da pasta", async () => {
  const ids = [
    "../segredo",
    "2026-12-28-181530/../../x",
    "2026-12-28-181530\n",
    "2026-12-28-181530.json",
    "",
    null,
  ];
  for (const id of ids) {
    expect(readReport(id, folder)).rejects.toThrow("Laudo inválido: id");
    expect(writeReport({ ...report(1), id }, folder)).rejects.toThrow("id");
  }
  expect(await readdir(folder)).toEqual([]);
});

test("o endereço do controle não chega ao disco", async () => {
  const base = report(1);
  const leaky = {
    ...base,
    serial: "a1:b2:c3:d4:e5:f6",
    controller: {
      ...base.controller,
      name: "Controle A1:B2:C3:D4:E5:F6",
      uniq: "a1b2c3d4e5f6",
    },
  };
  await writeReport(leaky, folder);
  const saved = await readFile(join(folder, `${base.id}.json`), "utf-8");
  expect(saved).not.toMatch(/a1:?b2:?c3/i);
  expect(saved).toContain("[removido]");
});

test("repetir o mesmo laudo é inofensivo, sobrescrever é recusado", async () => {
  const base = report(1);
  await writeReport(base, folder);
  await writeReport(base, folder);
  const other = { ...base, opinion: { ...base.opinion, headline: "Outro" } };
  expect(writeReport(other, folder)).rejects.toThrow("Já existe");
});

test("recusa laudo incompleto", () => {
  expect(writeReport({ schema: 1 }, folder)).rejects.toThrow("Laudo inválido");
});
