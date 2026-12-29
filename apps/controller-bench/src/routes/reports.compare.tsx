import { buttonVariants } from "@lab/ui/components/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@lab/ui/components/select";
import {
  ClientOnly,
  Link,
  createFileRoute,
  useNavigate,
} from "@tanstack/react-router";
import { cn } from "cn";
import { Schema } from "effect";
import { useId } from "react";

import { ComparisonTable } from "@/components/report/comparison-table";
import {
  HistoryLoading,
  HistoryNotice,
} from "@/components/report/history-notice";
import { RestOverlay } from "@/components/report/rest-overlay";
import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import { formatDateTime } from "@/diagnosis/format";
import { m } from "@/paraglide/messages.js";
import { choosePair, comparable, compareReports } from "@/reports/compare";
import { useReports } from "@/reports/use-reports";

const ReportPicker = ({
  label,
  reports,
  value,
  onChange,
}: {
  label: string;
  reports: Report[];
  value: Report;
  onChange: (id: string) => void;
}) => {
  const labelId = useId();
  const items = reports.map(({ controller, createdAt, id }) => ({
    label: `${formatDateTime(createdAt)} · ${controller.name}`,
    value: id,
  }));
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={labelId} className="type-plate text-lg">
        {label}
      </span>
      <Select
        items={items}
        value={value.id}
        onValueChange={(id) => {
          if (id) {
            onChange(id);
          }
        }}
      >
        <SelectTrigger
          aria-labelledby={labelId}
          className="w-full min-w-0 text-base data-[size=default]:h-10"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-base">{describeReport(value).headline}</p>
      <Link
        to="/reports/$id"
        params={{ id: value.id }}
        className="self-start text-sm underline decoration-signal decoration-2 underline-offset-4"
      >
        {m.reports_open_saved()}
      </Link>
    </div>
  );
};

const NothingToCompare = () => (
  <main className="flex flex-1 flex-col items-start justify-center gap-5 paper-grid p-4 sm:p-10">
    <HistoryNotice />
    <h1 className="type-poster text-6xl text-balance sm:text-8xl">
      {m.reports_compare_none_title()}
    </h1>
    <p className="max-w-prose text-lg">{m.reports_compare_none_text()}</p>
    <div className="flex flex-wrap gap-2">
      <Link to="/test" className={cn(buttonVariants({ size: "lg" }))}>
        {m.reports_start_test()}
      </Link>
      <Link
        to="/reports"
        className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
      >
        {m.reports_all()}
      </Link>
    </div>
  </main>
);

const Comparison = () => {
  const reports = useReports();
  const chosen = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const pair = choosePair(reports, chosen);
  if (!pair) {
    return <NothingToCompare />;
  }
  const { after, before } = pair;
  const { model } = after.controller;
  const { changes, unchanged } = compareReports(before, after);
  const choose = (next: { before: string; after: string }) =>
    navigate({ replace: true, resetScroll: false, search: next });

  return (
    <main className="flex flex-1 flex-col gap-8 p-4 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
        <h1 className="type-poster text-5xl text-balance sm:text-8xl">
          {m.reports_title_compare()}
        </h1>
        <Link
          to="/reports"
          className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
        >
          {m.reports_all()}
        </Link>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid gap-5 md:grid-cols-2 md:gap-8">
          <ReportPicker
            label={m.reports_compare_before()}
            value={before}
            reports={reports.filter(
              ({ controller, id }) =>
                controller.model === model && id !== after.id
            )}
            onChange={(id) => choose({ after: after.id, before: id })}
          />
          <ReportPicker
            label={m.reports_compare_after()}
            value={after}
            reports={comparable(reports)}
            // Choosing the other side again swaps the two.
            onChange={(id) =>
              choose({
                after: id,
                before: id === before.id ? after.id : before.id,
              })
            }
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {m.reports_compare_unit_note()}
        </p>
      </div>

      <section className="min-w-0">
        <h2 className="type-plate text-lg">
          {m.reports_compare_changes_title()}
        </h2>
        <p className="mt-1 text-base">
          {changes.length === 0
            ? m.reports_compare_same()
            : `${m.reports_compare_summary({ count: changes.length })} ${m.reports_compare_unchanged({ count: unchanged })}`}
        </p>
        {changes.length > 0 ? (
          <div className="mt-2 border-2 border-rule bg-card">
            <ComparisonTable changes={changes} model={model} />
          </div>
        ) : null}
      </section>

      <section className="min-w-0">
        <h2 className="type-plate text-lg">
          {m.reports_compare_sticks_title()}
        </h2>
        <div className="mt-2 grid gap-4 md:grid-cols-2">
          {(["left", "right"] as const).map((stick, i) => (
            <RestOverlay
              key={stick}
              before={before}
              after={after}
              stick={stick}
              figure={String(i + 1)}
            />
          ))}
        </div>
      </section>
    </main>
  );
};

const ComparePage = () => (
  <ClientOnly fallback={<HistoryLoading />}>
    <Comparison />
  </ClientOnly>
);

const Search = Schema.Struct({
  after: Schema.optionalKey(Schema.String),
  before: Schema.optionalKey(Schema.String),
});

export const Route = createFileRoute("/reports/compare")({
  validateSearch: Schema.toStandardSchemaV1(Search),
  head: () => ({
    meta: [{ title: `${m.reports_title_compare()} · ${m.shell_product()}` }],
  }),
  component: ComparePage,
});
