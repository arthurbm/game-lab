import { Schema } from "effect";

import { m } from "@/paraglide/messages.js";

const REASONS = [
  // The file
  "not-json",
  "too-large",
  "unreadable",
  // The report
  "invalid",
  "conflict",
  "simulated",
  // The browser storage
  "full",
  "blocked",
  "corrupted",
] as const;
export type ReportProblem = (typeof REASONS)[number];

/** Why a report did not get in, or did not leave. */
// oxlint-disable-next-line unicorn/throw-new-error -- builds a class, it is not an error being thrown
export class ReportError extends Schema.TaggedError<ReportError>()(
  "ReportError",
  { cause: Schema.optional(Schema.Unknown), reason: Schema.Literals(REASONS) }
) {}

const MESSAGES: Record<ReportProblem, () => string> = {
  blocked: () => m.reports_problem_blocked(),
  conflict: () => m.reports_problem_conflict(),
  corrupted: () => m.reports_problem_corrupted(),
  full: () => m.reports_problem_full(),
  invalid: () => m.reports_problem_invalid(),
  "not-json": () => m.reports_problem_not_json(),
  simulated: () => m.reports_problem_simulated(),
  "too-large": () => m.reports_problem_too_large(),
  unreadable: () => m.reports_problem_unreadable(),
};

export const problemText = (problem: ReportProblem): string =>
  MESSAGES[problem]();
