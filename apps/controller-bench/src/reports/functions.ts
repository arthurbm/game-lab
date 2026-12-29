import { hasLocalHost } from "@lab/controller/server/local-request";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import type { Report } from "@/diagnosis/contract";

import { parseReport, parseReportId } from "./parse-report";
import { readReport, readReports, writeReport } from "./storage";

/** Pedidos de outro site o próprio Start já recusa nas server functions. */
const assertLocal = () => {
  if (!hasLocalHost(getRequest())) {
    throw new Error("Acesso só pela própria máquina.");
  }
};

/** Grava em ./laudos/<id>.json. Uso: `await saveLaudo({ data: laudo })`. */
export const saveReport = createServerFn({ method: "POST" })
  .validator((input: Report) => parseReport(input))
  .handler(({ data }) => {
    assertLocal();
    return writeReport(data);
  });

/** Todos os laudos, do mais novo para o mais antigo. */
export const listReports = createServerFn({ method: "GET" }).handler(() => {
  assertLocal();
  return readReports();
});

/** null quando não existe. Uso: `await getLaudo({ data: id })`. */
export const getReport = createServerFn({ method: "GET" })
  .validator((id: string) => parseReportId(id))
  .handler(({ data }) => {
    assertLocal();
    return readReport(data);
  });
