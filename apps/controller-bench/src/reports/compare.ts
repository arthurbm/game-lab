/** What changed between two reports of the same controller model. */

import type { Report, Results, Step, Verdict } from "@/diagnosis/contract";
import { DIRECTIONS, centerOffset, reachOf } from "@/diagnosis/results";
import type { Direction } from "@/diagnosis/results";
import { reportSteps } from "@/diagnosis/steps";
import { stepKey, stepVerdict } from "@/lib/parts";

export type MetricId =
  | "answered"
  | "bounces"
  | "coverage"
  | "max"
  | "noise"
  | "offCenter"
  | `reach-${Direction}`
  | "rest"
  | "stuck";

export type Trend = "better" | "different" | "worse";

interface Metric {
  id: MetricId;
  /** Percent, count, or 0 and 1 for "stuck": what the page shows, rounded. */
  value: number;
  /** null when a change says nothing about the controller. */
  better: "higher" | "lower" | null;
}

export interface MetricChange {
  id: MetricId;
  /** null when that report has no measurement of this input. */
  before: number | null;
  after: number | null;
  /** In points for percentages. null when one side is missing. */
  delta: number | null;
  trend: Trend;
}

export interface InputChange {
  step: Step;
  before: Verdict;
  after: Verdict;
  /** null when the verdict is the same. */
  trend: Trend | null;
  /** Only the numbers that changed. */
  metrics: MetricChange[];
}

/**
 * Whole points. One reading step of a DualShock 4 is 0.8%, so anything finer is
 * noise, and rounding first keeps "18% to 14%" and "-4" in agreement.
 */
const points = (fraction: number) => Math.round(fraction * 100);

const metricsOf = (step: Step, results: Results): Metric[] => {
  if (step.kind === "rest" || stepVerdict(step, results) === "untested") {
    return [];
  }
  if (step.kind === "button") {
    const { answered, bounces, stuck } = results.buttons[step.button];
    return [
      { better: "higher", id: "answered", value: answered },
      { better: "lower", id: "bounces", value: bounces },
      { better: "lower", id: "stuck", value: Number(stuck) },
    ];
  }
  if (step.kind === "trigger") {
    const { max, rest } = results.triggers[step.trigger];
    return [
      { better: "lower", id: "rest", value: points(rest) },
      { better: "higher", id: "max", value: points(max) },
    ];
  }
  if (step.kind === "touchpad") {
    const { coverage } = results.touchpad;
    // How much was covered also depends on the finger.
    return [{ better: null, id: "coverage", value: points(coverage) }];
  }
  const stick = results.sticks[step.stick];
  const reach = reachOf(stick);
  return [
    { better: "lower", id: "offCenter", value: points(centerOffset(stick)) },
    { better: "lower", id: "noise", value: points(stick.rest.noise) },
    ...DIRECTIONS.map((direction): Metric => ({
      better: "higher",
      id: `reach-${direction}`,
      value: points(reach[direction]),
    })),
  ];
};

const metricTrend = (better: Metric["better"], delta: number): Trend => {
  if (better === null) {
    return "different";
  }
  return (better === "higher") === delta > 0 ? "better" : "worse";
};

const compareMetrics = (before: Metric[], after: Metric[]): MetricChange[] => {
  // One side can be untested; both list the same metrics otherwise.
  const listed = before.length > 0 ? before : after;
  return listed.flatMap(({ better, id }): MetricChange[] => {
    const from = before.find((metric) => metric.id === id)?.value ?? null;
    const to = after.find((metric) => metric.id === id)?.value ?? null;
    if (from === to) {
      return [];
    }
    if (from === null || to === null) {
      return [{ after: to, before: from, delta: null, id, trend: "different" }];
    }
    return [
      {
        after: to,
        before: from,
        delta: to - from,
        id,
        trend: metricTrend(better, to - from),
      },
    ];
  });
};

/** Intermittent and out of spec are different faults, not better or worse. */
const RANK: Record<Verdict, number | null> = {
  approved: 2,
  intermittent: 1,
  "no-response": 0,
  "out-of-spec": 1,
  untested: null,
};

const verdictTrend = (before: Verdict, after: Verdict): Trend | null => {
  if (before === after) {
    return null;
  }
  const [from, to] = [RANK[before], RANK[after]];
  if (from === null || to === null || from === to) {
    return "different";
  }
  return to > from ? "better" : "worse";
};

/** Inputs listed by either report, in sheet order. */
const sharedSteps = (before: Report, after: Report): Step[] => {
  const steps = reportSteps(after.controller);
  const keys = new Set(steps.map(stepKey));
  return [
    ...steps,
    ...reportSteps(before.controller).filter(
      (step) => !keys.has(stepKey(step))
    ),
  ];
};

export const compareReports = (
  before: Report,
  after: Report
): { changes: InputChange[]; unchanged: number } => {
  const steps = sharedSteps(before, after);
  const changes = steps
    .map((step): InputChange => {
      const from = stepVerdict(step, before.results);
      const to = stepVerdict(step, after.results);
      return {
        after: to,
        before: from,
        metrics: compareMetrics(
          metricsOf(step, before.results),
          metricsOf(step, after.results)
        ),
        step,
        trend: verdictTrend(from, to),
      };
    })
    .filter(({ metrics, trend }) => trend !== null || metrics.length > 0);
  return { changes, unchanged: steps.length - changes.length };
};

/** Reports that have at least one other of the same model to compare with. */
export const comparable = (reports: Report[]): Report[] =>
  reports.filter((report) =>
    reports.some(
      (other) =>
        other.id !== report.id &&
        other.controller.model === report.controller.model
    )
  );

/**
 * The pair to show. `reports` comes newest first. What the reader chose is kept
 * while it makes sense; the rest falls back to the newest report and the one made
 * just before it.
 */
export const choosePair = (
  reports: Report[],
  chosen: { before?: string; after?: string }
): { before: Report; after: Report } | null => {
  const options = comparable(reports);
  const wanted = options.find(({ id }) => id === chosen.before);
  const after =
    options.find(({ id }) => id === chosen.after) ??
    options.find(
      ({ controller, id }) =>
        !wanted ||
        (id !== wanted.id && controller.model === wanted.controller.model)
    );
  if (!after) {
    return null;
  }
  const others = options.filter(
    ({ controller, id }) =>
      id !== after.id && controller.model === after.controller.model
  );
  const before =
    others.find(({ id }) => id === chosen.before) ??
    others.find(({ createdAt }) => createdAt < after.createdAt) ??
    others.at(-1);
  return before ? { after, before } : null;
};
