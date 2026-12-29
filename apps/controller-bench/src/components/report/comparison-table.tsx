import type { ControllerModel } from "@lab/controller/contract";
import { InlineStamp } from "@lab/ui/components/manual/stamp";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table";
import { cn } from "cn";

import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Verdict } from "@/diagnosis/contract";
import { formatPercent, formatSigned } from "@/diagnosis/format";
import { VERDICT_TONES, stepKey, stepName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import type {
  InputChange,
  MetricChange,
  MetricId,
  Trend,
} from "@/reports/compare";

const METRICS: Record<MetricId, () => string> = {
  answered: () => m.reports_metric_answered(),
  bounces: () => m.reports_metric_bounces(),
  coverage: () => m.reports_metric_coverage(),
  max: () => m.reports_metric_max(),
  noise: () => m.reports_metric_noise(),
  offCenter: () => m.reports_metric_off_center(),
  "reach-down": () => m.reports_metric_reach_down(),
  "reach-left": () => m.reports_metric_reach_left(),
  "reach-right": () => m.reports_metric_reach_right(),
  "reach-up": () => m.reports_metric_reach_up(),
  rest: () => m.reports_metric_rest(),
  stuck: () => m.reports_metric_stuck(),
};

const TRENDS: Record<Trend, { label: () => string; text: string }> = {
  better: { label: () => m.reports_compare_better(), text: "text-ok" },
  different: { label: () => m.reports_compare_different(), text: "" },
  worse: { label: () => m.reports_compare_worse(), text: "text-fault" },
};

/** Always in words: a smaller number is often the better one. */
const TrendMark = ({ trend }: { trend: Trend }) => (
  <span className={cn("font-sans font-semibold", TRENDS[trend].text)}>
    {TRENDS[trend].label()}
  </span>
);

const COUNTS: ReadonlySet<MetricId> = new Set(["answered", "bounces"]);

const metricValue = (id: MetricId, value: number | null): string => {
  if (value === null) {
    return m.reports_measure_none();
  }
  if (id === "stuck") {
    return value === 1 ? m.reports_yes() : m.reports_no();
  }
  return COUNTS.has(id) ? String(value) : formatPercent(value / 100);
};

const metricDelta = ({ delta, id }: MetricChange): string | null => {
  if (delta === null || id === "stuck") {
    return null;
  }
  const value = formatSigned(delta);
  return COUNTS.has(id) ? value : m.reports_points({ value });
};

/** The symbol always shows; on a phone the word goes under it. */
const VerdictCell = ({ verdict }: { verdict: Verdict }) => (
  <InlineStamp
    tone={VERDICT_TONES[verdict]}
    className="whitespace-normal max-sm:flex-col max-sm:items-start max-sm:gap-0.5 max-sm:text-xs"
  >
    {VERDICT_LABELS[verdict]}
  </InlineStamp>
);

const CELL = "px-1.5 py-1.5 align-top whitespace-normal sm:px-2";

const InputRows = ({
  change,
  model,
}: {
  change: InputChange;
  model: ControllerModel;
}) => {
  const { after, before, metrics, step, trend } = change;
  return (
    <TableBody className="border-b border-rule last:border-b-0">
      <TableRow className="border-0">
        <TableHead
          scope="rowgroup"
          className={cn(CELL, "h-auto font-semibold")}
        >
          {stepName(step, model)}
        </TableHead>
        <TableCell className={CELL}>
          <VerdictCell verdict={before} />
        </TableCell>
        <TableCell className={CELL}>
          <VerdictCell verdict={after} />
        </TableCell>
        <TableCell className={CELL}>
          {trend ? (
            <TrendMark trend={trend} />
          ) : (
            <span className="text-muted-foreground">
              {m.reports_compare_same_verdict()}
            </span>
          )}
        </TableCell>
      </TableRow>
      {metrics.map((metric) => (
        <TableRow key={metric.id} className="border-0">
          <TableHead
            scope="row"
            className={cn(CELL, "h-auto pl-4 font-normal sm:pl-6")}
          >
            {METRICS[metric.id]()}
          </TableHead>
          <TableCell className={cn(CELL, "type-reading")}>
            {metricValue(metric.id, metric.before)}
          </TableCell>
          <TableCell className={cn(CELL, "type-reading")}>
            {metricValue(metric.id, metric.after)}
          </TableCell>
          <TableCell className={cn(CELL, "type-reading")}>
            <span className="inline-flex flex-wrap gap-x-2">
              {metricDelta(metric)}
              <TrendMark trend={metric.trend} />
            </span>
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  );
};

/** Before, after and change, one group of rows per input. */
export const ComparisonTable = ({
  changes,
  model,
}: {
  changes: InputChange[];
  model: ControllerModel;
}) => (
  <Table className="text-sm">
    <colgroup>
      <col className="w-[31%]" />
      <col className="w-[23%]" />
      <col className="w-[23%]" />
      <col className="w-[23%]" />
    </colgroup>
    <TableHeader>
      <TableRow className="border-rule bg-secondary hover:bg-secondary">
        <TableHead className="h-8 px-1.5 sm:px-2">
          {m.reports_column_input()}
        </TableHead>
        <TableHead className="h-8 px-1.5 sm:px-2">
          {m.reports_compare_before()}
        </TableHead>
        <TableHead className="h-8 px-1.5 sm:px-2">
          {m.reports_compare_after()}
        </TableHead>
        <TableHead className="h-8 px-1.5 sm:px-2">
          {m.reports_compare_change()}
        </TableHead>
      </TableRow>
    </TableHeader>
    {changes.map((change) => (
      <InputRows key={stepKey(change.step)} change={change} model={model} />
    ))}
  </Table>
);
