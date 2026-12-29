import { Button, buttonVariants } from "@lab/ui/components/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@lab/ui/components/empty";
import { ToneMark } from "@lab/ui/components/manual/stamp";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table";
import { ClientOnly, Link, createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import { DownloadIcon } from "lucide-react";
import { useState } from "react";

import { DeleteButton, DeletePrompt } from "@/components/report/delete-report";
import {
  HistoryLoading,
  HistoryNotice,
} from "@/components/report/history-notice";
import { ImportReports } from "@/components/report/import-reports";
import { VERDICTS, VERDICT_LABELS } from "@/diagnosis/contract";
import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import { formatDateTime } from "@/diagnosis/format";
import { verdictCounts } from "@/diagnosis/steps";
import { VERDICT_TONES } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { comparable } from "@/reports/compare";
import { downloadReports } from "@/reports/files";
import { useReports } from "@/reports/use-reports";

const Counts = ({ report }: { report: Report }) => {
  const counts = verdictCounts(report);
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {VERDICTS.filter((verdict) => counts[verdict] > 0).map((verdict) => (
        <li
          key={verdict}
          title={VERDICT_LABELS[verdict]}
          className="flex items-center gap-1"
        >
          <ToneMark tone={VERDICT_TONES[verdict]} />
          <span className="type-reading">{counts[verdict]}</span>
          <span className="sr-only">{VERDICT_LABELS[verdict]}</span>
        </li>
      ))}
    </ul>
  );
};

const ReportRows = ({ report, number }: { report: Report; number: number }) => {
  const [asking, setAsking] = useState(false);
  const { headline } = describeReport(report);
  return (
    <>
      <TableRow className="relative">
        <TableCell className="text-right align-top">
          <span className="type-poster text-2xl">{number}</span>
        </TableCell>
        <TableCell className="align-top whitespace-normal">
          <Link
            to="/reports/$id"
            params={{ id: report.id }}
            className="font-semibold underline decoration-signal decoration-2 underline-offset-4 after:absolute after:inset-0 focus-visible:outline-3 focus-visible:outline-ring"
          >
            {formatDateTime(report.createdAt)}
          </Link>
          <p className="mt-0.5 text-sm wrap-anywhere text-muted-foreground">
            {report.controller.name}
          </p>
          <p className="mt-1 md:hidden">{headline}</p>
          <div className="mt-2 sm:hidden">
            <Counts report={report} />
          </div>
        </TableCell>
        <TableCell className="align-top whitespace-normal max-md:hidden">
          {headline}
        </TableCell>
        <TableCell className="align-top max-sm:hidden">
          <Counts report={report} />
        </TableCell>
        <TableCell className="align-top">
          {/* Above the row's link, which covers the whole line. */}
          <div className="relative z-10">
            <DeleteButton
              compact
              report={report}
              open={asking}
              onClick={() => setAsking(true)}
            />
          </div>
        </TableCell>
      </TableRow>
      {asking ? (
        <TableRow className="bg-secondary hover:bg-secondary">
          <TableCell colSpan={5} className="p-3">
            <DeletePrompt
              report={report}
              onClose={() => setAsking(false)}
              onDeleted={() => setAsking(false)}
            />
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
};

const NoReports = () => (
  <Empty>
    <EmptyHeader className="max-w-lg">
      <EmptyTitle className="type-poster text-6xl font-extrabold sm:text-7xl">
        <h1>{m.reports_empty_title()}</h1>
      </EmptyTitle>
      <EmptyDescription className="text-lg text-foreground">
        {m.reports_empty_text()}
      </EmptyDescription>
    </EmptyHeader>
    <Link to="/test" className={cn(buttonVariants({ size: "lg" }))}>
      {m.reports_start_test()}
    </Link>
  </Empty>
);

const ReportTable = ({ reports }: { reports: Report[] }) => (
  <>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="type-poster text-6xl sm:text-8xl">
          {m.reports_title()}
        </h1>
        <p className="mt-2 text-base">{m.reports_intro()}</p>
      </div>
      {comparable(reports).length > 0 ? (
        <Link
          to="/reports/compare"
          className={cn(buttonVariants({ size: "lg" }))}
        >
          {m.reports_compare_open()}
        </Link>
      ) : null}
    </div>
    <div className="border-2 border-rule bg-card">
      <Table className="text-base">
        <TableHeader>
          <TableRow className="border-rule bg-secondary hover:bg-secondary">
            <TableHead className="w-14 text-right">
              {m.reports_column_revision()}
            </TableHead>
            <TableHead>{m.reports_column_date()}</TableHead>
            <TableHead className="max-md:hidden">
              {m.reports_column_opinion()}
            </TableHead>
            <TableHead className="max-sm:hidden">
              {m.reports_column_result()}
            </TableHead>
            <TableHead className="w-13">
              <span className="sr-only">{m.reports_column_actions()}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {reports.map((report, i) => (
            <ReportRows
              key={report.id}
              report={report}
              number={reports.length - i}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  </>
);

const ReportList = () => {
  const reports = useReports();
  const empty = reports.length === 0;
  return (
    <main
      className={cn(
        "flex flex-1 flex-col gap-6 p-4 sm:p-8",
        empty && "paper-grid"
      )}
    >
      <HistoryNotice />
      {empty ? <NoReports /> : <ReportTable reports={reports} />}
      {/* The same element with or without reports: the first import keeps its result. */}
      <ImportReports>
        {empty ? null : (
          <Button
            variant="outline"
            size="lg"
            onClick={() => downloadReports(reports)}
          >
            <DownloadIcon data-icon="inline-start" />
            {m.reports_export_all()}
          </Button>
        )}
      </ImportReports>
    </main>
  );
};

const ReportsPage = () => (
  <ClientOnly fallback={<HistoryLoading />}>
    <ReportList />
  </ClientOnly>
);

export const Route = createFileRoute("/reports/")({
  head: () => ({
    meta: [{ title: `${m.reports_title()} · ${m.shell_product()}` }],
  }),
  component: ReportsPage,
});
