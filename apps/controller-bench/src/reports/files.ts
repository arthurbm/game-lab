/** Reports as files: the only backup of a history that lives in one browser. */

import { Effect } from "effect";

import type { Report } from "@/diagnosis/contract";

import { ReportError } from "./problem";
import type { ReportProblem } from "./problem";
import type { ImportSummary, ReportStore } from "./storage";

/** Twice what the browser storage holds, so any export fits. */
const MAX_FILE_BYTES = 10_000_000;

export type FileOutcome =
  | { file: string; problem: ReportProblem }
  | { file: string; summary: ImportSummary };

const importFile = (store: ReportStore, file: File) =>
  Effect.gen(function* readAndImport() {
    if (file.size > MAX_FILE_BYTES) {
      return yield* new ReportError({ reason: "too-large" });
    }
    const text = yield* Effect.tryPromise({
      catch: (cause) => new ReportError({ cause, reason: "unreadable" }),
      try: () => file.text(),
    });
    return yield* store.importText(text);
  }).pipe(
    Effect.match({
      onFailure: ({ reason }): FileOutcome => ({
        file: file.name,
        problem: reason,
      }),
      onSuccess: (summary): FileOutcome => ({ file: file.name, summary }),
    })
  );

/** One at a time, so a repeated report is found in the file before it. */
export const importFiles = (
  store: ReportStore,
  files: File[]
): Effect.Effect<FileOutcome[]> =>
  Effect.all(files.map((file) => importFile(store, file)));

export const exportText = (content: Report | Report[]): string =>
  `${JSON.stringify(content, null, 2)}\n`;

const download = (name: string, content: Report | Report[]) => {
  const url = URL.createObjectURL(
    new Blob([exportText(content)], { type: "application/json" })
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Not right away: some browsers read the address after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export const downloadReport = (report: Report) =>
  download(`report-${report.id}.json`, report);

export const downloadReports = (reports: Report[]) =>
  download(`reports-${new Date().toISOString().slice(0, 10)}.json`, reports);
