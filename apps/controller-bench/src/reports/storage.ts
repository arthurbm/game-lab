/**
 * The report history, kept in the browser.
 *
 * It lives in localStorage and not IndexedDB. A report takes about 4 KB, so the
 * usual 5 MB hold over a thousand of them, and TanStack DB's localStorage
 * collection gives what matters here: a write that has finished or failed when the
 * call returns, and every open tab in step.
 */

import {
  createCollection,
  localStorageCollectionOptions,
} from "@tanstack/react-db";
import type { StorageApi } from "@tanstack/react-db";
import { Effect, Equal, Option, Result, Schema } from "effect";

import type { Report } from "@/diagnosis/contract";

import { ReportError } from "./problem";
import type { ReportProblem } from "./problem";
import { ReportSchema, parseReport } from "./schema";

export const STORAGE_KEY = "lab-reports";

/** What stops the whole history from working, found when it is opened. */
type StorageProblem = Extract<ReportProblem, "blocked" | "corrupted">;

export interface ImportSummary {
  added: number;
  /** Already in the history, with the same content. */
  known: number;
  rejected: ReportProblem[];
}

/** Reads as empty and refuses writes, so nothing overwrites what is there. */
const closedStorage = (problem: StorageProblem): StorageApi => {
  const refuse = () => {
    throw new ReportError({ reason: problem });
  };
  return { getItem: () => null, removeItem: refuse, setItem: refuse };
};

/** The envelope TanStack DB writes. Each report is checked when it is read. */
const decodeHistory = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Record(
      Schema.String,
      Schema.Struct({
        data: Schema.Record(Schema.String, Schema.Unknown),
        versionKey: Schema.String,
      })
    )
  )
);

const inspect = (
  open: () => StorageApi
): { problem: StorageProblem | null; storage: StorageApi } => {
  try {
    const storage = open();
    const saved = storage.getItem(STORAGE_KEY);
    return saved === null || Option.isSome(decodeHistory(saved))
      ? { problem: null, storage }
      : { problem: "corrupted", storage: closedStorage("corrupted") };
  } catch {
    // Reading `window.localStorage` itself throws when site data is blocked.
    return { problem: "blocked", storage: closedStorage("blocked") };
  }
};

const storageError = (cause: unknown): ReportError => {
  if (cause instanceof ReportError) {
    return cause;
  }
  const full =
    cause instanceof DOMException && cause.name === "QuotaExceededError";
  return new ReportError({ cause, reason: full ? "full" : "blocked" });
};

const parseJson = (text: string): Effect.Effect<unknown, ReportError> =>
  Effect.try({
    catch: (cause) => new ReportError({ cause, reason: "not-json" }),
    try: (): unknown => JSON.parse(text),
  });

/** `open` is a function because reaching for the storage can already throw. */
export const createReportStore = (open: () => StorageApi) => {
  const { problem, storage } = inspect(open);
  const collection = createCollection(
    localStorageCollectionOptions({
      // Kept for the life of the page: a save can come with no list on screen.
      gcTime: 0,
      getKey: ({ id }) => id,
      schema: Schema.toStandardSchemaV1(ReportSchema),
      startSync: true,
      storage,
      storageKey: STORAGE_KEY,
    })
  );

  const add = (reports: Report[]) =>
    reports.length === 0
      ? Effect.void
      : Effect.tryPromise({
          catch: storageError,
          try: () => collection.insert(reports).when("settled"),
        });

  /** Checks one report against the history. A report is never overwritten. */
  const admit = (input: unknown, pending: ReadonlyMap<string, Report>) =>
    Effect.gen(function* admitReport() {
      const report = yield* parseReport(input);
      if (report.controller.source === "simulator") {
        return yield* new ReportError({ reason: "simulated" });
      }
      const existing = pending.get(report.id) ?? collection.get(report.id);
      if (existing === undefined) {
        return { known: false, report };
      }
      // Rows from the collection carry extra fields; parsing drops them.
      return Equal.equals(yield* parseReport(existing), report)
        ? { known: true, report }
        : yield* new ReportError({ reason: "conflict" });
    });

  return {
    collection,
    problem,

    /** Saving the same report twice is harmless. */
    save: Effect.fnUntraced(function* save(report: Report) {
      const admitted = yield* admit(report, new Map());
      if (!admitted.known) {
        yield* add([admitted.report]);
      }
    }),

    remove: (id: string) =>
      Effect.tryPromise({
        catch: storageError,
        try: () => collection.delete(id).when("settled"),
      }),

    /** One report or a list. The valid ones get in even when others do not. */
    importText: Effect.fnUntraced(function* importText(text: string) {
      const content = yield* parseJson(text);
      const inputs: unknown[] = Array.isArray(content) ? content : [content];
      const summary: ImportSummary = { added: 0, known: 0, rejected: [] };
      const fresh = new Map<string, Report>();
      for (const input of inputs) {
        const result = yield* Effect.result(admit(input, fresh));
        if (Result.isFailure(result)) {
          summary.rejected.push(result.failure.reason);
        } else if (result.success.known) {
          summary.known += 1;
        } else {
          fresh.set(result.success.report.id, result.success.report);
        }
      }
      yield* add([...fresh.values()]);
      summary.added = fresh.size;
      return summary;
    }),
  };
};

export type ReportStore = ReturnType<typeof createReportStore>;

let browserStore: ReportStore | undefined;

/**
 * The history of this browser. Created on first use and never on the server,
 * where one instance would be shared between everyone's requests.
 */
export const reportStore = (): ReportStore => {
  if (typeof window === "undefined") {
    throw new TypeError("The report history only exists in the browser.");
  }
  browserStore ??= createReportStore(() => window.localStorage);
  return browserStore;
};
