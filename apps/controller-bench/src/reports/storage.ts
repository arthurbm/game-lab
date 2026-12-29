import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { Report } from "@/diagnosis/contract";

import { parseReport, parseReportId } from "./parse-report";

const DEFAULT_FOLDER = resolve(process.cwd(), "laudos");

const hasCode = (error: unknown, code: string) =>
  error instanceof Error && "code" in error && error.code === code;

/** Um laudo é o registro de uma data: gravar por cima é recusado. */
export const writeReport = async (
  input: unknown,
  folder = DEFAULT_FOLDER
): Promise<{ id: string }> => {
  const report = parseReport(input);
  const path = join(folder, `${report.id}.json`);
  const content = `${JSON.stringify(report, null, 2)}\n`;
  await mkdir(folder, { recursive: true });
  try {
    await writeFile(path, content, { flag: "wx" });
  } catch (error) {
    if (!hasCode(error, "EEXIST")) {
      throw error;
    }
    // Salvar duas vezes o mesmo laudo é inofensivo.
    if ((await readFile(path, "utf-8")) !== content) {
      throw new Error(`Já existe outro laudo com o id ${report.id}.`, {
        cause: error,
      });
    }
  }
  return { id: report.id };
};

export const readReport = async (
  id: unknown,
  folder = DEFAULT_FOLDER
): Promise<Report | null> => {
  const path = join(folder, `${parseReportId(id)}.json`);
  try {
    return parseReport(JSON.parse(await readFile(path, "utf-8")));
  } catch (error) {
    if (hasCode(error, "ENOENT")) {
      return null;
    }
    throw error;
  }
};

/** Do mais novo para o mais antigo. Um arquivo ilegível é pulado, com aviso. */
export const readReports = async (
  folder = DEFAULT_FOLDER
): Promise<Report[]> => {
  let names: string[];
  try {
    names = await readdir(folder);
  } catch (error) {
    if (hasCode(error, "ENOENT")) {
      return [];
    }
    throw error;
  }
  const reports = await Promise.all(
    names
      .filter((name) => name.endsWith(".json"))
      .map(async (name) => {
        try {
          return await readReport(name.slice(0, -".json".length), folder);
        } catch {
          console.warn(`[laudos] arquivo ignorado: ${name}`);
          return null;
        }
      })
  );
  return reports
    .filter((report) => report !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
};
