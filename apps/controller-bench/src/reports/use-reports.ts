import { useLiveQuery } from "@tanstack/react-db";
import { Effect, Option } from "effect";
import { useMemo } from "react";

import type { Report } from "@/diagnosis/contract";

import { parseReport } from "./schema";
import { reportStore } from "./storage";

/** A row edited by hand or written by a later version is left out, not shown. */
const readable = (row: unknown): Report[] =>
  Option.toArray(Effect.runSync(Effect.option(parseReport(row))));

/** Every saved report, newest first. Only for components under ClientOnly. */
export const useReports = (): Report[] => {
  const { data } = useLiveQuery({
    query: (q) =>
      q
        .from({ report: reportStore().collection })
        .orderBy(({ report }) => report.createdAt, "desc"),
  });
  return useMemo(() => data.flatMap(readable), [data]);
};

/** The newest report of the same model made before this one. */
export const previousReport = (
  reports: Report[],
  { controller, createdAt }: Report
): Report | undefined =>
  reports.find(
    (other) =>
      other.controller.model === controller.model && other.createdAt < createdAt
  );
