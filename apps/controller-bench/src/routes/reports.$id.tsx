import { Button, buttonVariants } from "@lab/ui/components/button";
import { Stamp } from "@lab/ui/components/manual/stamp";
import { TitleCell } from "@lab/ui/components/manual/title-block";
import {
  ClientOnly,
  Link,
  createFileRoute,
  useNavigate,
} from "@tanstack/react-router";
import { cn } from "cn";
import { DownloadIcon, PrinterIcon } from "lucide-react";
import { useEffect, useState } from "react";

import { ControllerTitleBlock } from "@/components/controller-title-block";
import { DeleteButton, DeletePrompt } from "@/components/report/delete-report";
import {
  HistoryLoading,
  HistoryNotice,
} from "@/components/report/history-notice";
import { OpinionBody } from "@/components/report/opinion";
import { ResultsTable } from "@/components/report/results-table";
import { SuspectFigure } from "@/components/report/suspect-figure";
import { VerdictFigure } from "@/components/report/verdict-figure";
import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import { formatDateTime } from "@/diagnosis/format";
import { overallVerdict } from "@/diagnosis/steps";
import { m } from "@/paraglide/messages.js";
import { downloadReport } from "@/reports/files";
import { previousReport, useReports } from "@/reports/use-reports";
import { useUiStore } from "@/stores/ui";

const ReportMissing = () => (
  <main className="flex flex-1 flex-col items-start justify-center gap-5 paper-grid p-4 sm:p-10">
    <HistoryNotice />
    <h1 className="type-poster text-6xl text-balance sm:text-8xl">
      {m.reports_missing_title()}
    </h1>
    <p className="max-w-prose text-lg">{m.reports_missing_text()}</p>
    <Link to="/reports" className={cn(buttonVariants({ size: "lg" }))}>
      {m.reports_all()}
    </Link>
  </main>
);

/** Always prints on paper, even with the page in blueprint. */
const usePaperOnPrint = () => {
  useEffect(() => {
    let previous = useUiStore.getState().theme;
    const before = () => {
      previous = useUiStore.getState().theme;
      useUiStore.getState().setTheme("light", { persist: false });
    };
    const after = () =>
      useUiStore.getState().setTheme(previous, { persist: false });
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
};

/** Switches to paper first, so the scene redraws in the printing colors. */
const print = () => {
  const { theme, setTheme } = useUiStore.getState();
  setTheme("light", { persist: false });
  const deadline = performance.now() + 4000;
  const wait = () => {
    const ready = document.querySelector("[data-print-ready=light]");
    if (!ready && performance.now() < deadline) {
      setTimeout(wait, 100);
      return;
    }
    window.print();
    setTheme(theme, { persist: false });
  };
  wait();
};

const Toolbar = ({
  report,
  previous,
}: {
  report: Report;
  previous: Report | undefined;
}) => {
  const [asking, setAsking] = useState(false);
  const navigate = useNavigate();
  return (
    <div className="border-b border-rule print:hidden">
      <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:gap-3 sm:px-8">
        <Link
          to="/reports"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
        >
          {m.reports_all()}
        </Link>
        {previous ? (
          <Link
            to="/reports/compare"
            search={{ after: report.id, before: previous.id }}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            {m.reports_compare_previous()}
          </Link>
        ) : null}
        <div className="flex flex-wrap gap-2 sm:ml-auto sm:gap-3">
          <DeleteButton
            report={report}
            open={asking}
            onClick={() => setAsking(true)}
          />
          <Button
            variant="outline"
            size="lg"
            onClick={() => downloadReport(report)}
          >
            <DownloadIcon data-icon="inline-start" />
            {m.reports_export_one()}
          </Button>
          <Button size="lg" onClick={print}>
            <PrinterIcon data-icon="inline-start" />
            {m.reports_print()}
          </Button>
        </div>
      </div>
      {asking ? (
        <div className="border-t border-rule bg-secondary px-4 py-3 sm:px-8">
          <DeletePrompt
            report={report}
            onClose={() => setAsking(false)}
            onDeleted={() => navigate({ to: "/reports" })}
          />
        </div>
      ) : null}
    </div>
  );
};

const ReportSheet = ({
  report,
  previous,
}: {
  report: Report;
  previous: Report | undefined;
}) => {
  usePaperOnPrint();
  const opinion = describeReport(report);
  const overall = overallVerdict(report);

  return (
    <main className="flex flex-1 flex-col">
      <Toolbar report={report} previous={previous} />
      <article className="flex flex-col gap-8 p-4 sm:p-8 print:gap-5 print:p-0">
        <header className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] print:grid-cols-2">
          <div className="flex flex-col items-start justify-between gap-6">
            <h1 className="type-poster text-[clamp(2.5rem,5.6vw,5.5rem)] text-balance print:text-4xl">
              {opinion.headline}
            </h1>
            <Stamp
              size="lg"
              tone={overall.tone}
              detail={formatDateTime(report.createdAt)}
              className="m-2"
            >
              {overall.label}
            </Stamp>
            <ControllerTitleBlock
              info={report.controller}
              className="w-full max-w-lg"
            >
              <TitleCell label={m.reports_number()} className="col-span-2">
                <span className="type-reading">{report.id}</span>
              </TitleCell>
            </ControllerTitleBlock>
          </div>
          <VerdictFigure report={report} />
        </header>

        <OpinionBody opinion={opinion} />
        <SuspectFigure report={report} />

        <section className="min-w-0 print:break-inside-avoid">
          <h2 className="type-plate text-lg">{m.reports_inputs_title()}</h2>
          <div className="mt-2 border-2 border-rule bg-card">
            <ResultsTable report={report} />
          </div>
        </section>
      </article>
    </main>
  );
};

const SavedReport = () => {
  const { id } = Route.useParams();
  const reports = useReports();
  const report = reports.find((other) => other.id === id);
  return report ? (
    <ReportSheet
      key={report.id}
      report={report}
      previous={previousReport(reports, report)}
    />
  ) : (
    <ReportMissing />
  );
};

const ReportPage = () => (
  <ClientOnly fallback={<HistoryLoading />}>
    <SavedReport />
  </ClientOnly>
);

export const Route = createFileRoute("/reports/$id")({
  head: () => ({
    meta: [{ title: `${m.reports_title_one()} · ${m.shell_product()}` }],
  }),
  component: ReportPage,
});
