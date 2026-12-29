import { useControllerStore } from "@lab/controller/store";
import { Button, buttonVariants } from "@lab/ui/components/button";
import { Notice } from "@lab/ui/components/manual/notice";
import { Stamp } from "@lab/ui/components/manual/stamp";
import { TickRuler } from "@lab/ui/components/manual/tick-ruler";
import type { TickRulerHandle } from "@lab/ui/components/manual/tick-ruler";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect, useRef } from "react";

import { ConnectionNotice } from "@/components/connection-notice";
import { OpinionBody } from "@/components/report/opinion";
import { SourceTag } from "@/components/source-tag";
import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import { overallVerdict, stepsToRedo, verdictCounts } from "@/diagnosis/steps";
import { useIsSimulated } from "@/hooks/use-is-simulated";
import { m } from "@/paraglide/messages.js";
import { downloadReport } from "@/reports/files";
import { problemText } from "@/reports/problem";
import type { ReportProblem } from "@/reports/problem";
import { previousReport, useReports } from "@/reports/use-reports";
import { useTestStore } from "@/stores/test-session";

const ACTION = cn(buttonVariants({ variant: "outline", size: "lg" }));

/** Saved: where to read it, and how it differs from the one before. */
const Saved = ({ report }: { report: Report }) => {
  const previous = previousReport(useReports(), report);
  return (
    <>
      <p>{m.reports_saved()}</p>
      <Link to="/reports/$id" params={{ id: report.id }} className={ACTION}>
        {m.reports_open_saved()}
      </Link>
      {previous ? (
        <Link
          to="/reports/compare"
          search={{ after: report.id, before: previous.id }}
          className={ACTION}
        >
          {m.reports_compare_previous()}
        </Link>
      ) : null}
    </>
  );
};

const NotSaved = ({
  problem,
  report,
}: {
  problem: ReportProblem;
  report: Report;
}) => {
  const save = useTestStore((state) => state.save);
  return (
    <>
      <p className="font-semibold text-fault">
        {m.reports_not_saved({ reason: problemText(problem) })}
      </p>
      <Button size="lg" onClick={save}>
        {m.reports_save_again()}
      </Button>
      <Button
        variant="outline"
        size="lg"
        onClick={() => downloadReport(report)}
      >
        {m.reports_export_unsaved()}
      </Button>
    </>
  );
};

export const SaveStatus = ({ report }: { report: Report }) => {
  const saving = useTestStore((state) => state.saving);
  if (saving?.status === "simulated") {
    return (
      <Notice title={m.reports_simulated_title()}>
        <p>{m.reports_simulated_text()}</p>
      </Notice>
    );
  }
  return (
    <div
      aria-live="polite"
      className="flex flex-wrap items-center gap-3 text-base"
    >
      {saving?.status === "saved" ? <Saved report={report} /> : null}
      {saving?.status === "error" ? (
        <NotSaved problem={saving.problem} report={report} />
      ) : null}
      {saving?.status === "saving" ? <p>{m.reports_saving()}</p> : null}
    </div>
  );
};

/** Redo from the controller itself: hold any button. */
export const Retest = ({ count }: { count: number }) => {
  const ruler = useRef<TickRulerHandle>(null);
  const simulated = useIsSimulated();
  const run = useTestStore((state) => state.run);
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  useEffect(
    () =>
      useTestStore.subscribe(({ hold, stage }) =>
        ruler.current?.set(stage === "armed" ? 1 : (hold?.progress ?? 0))
      ),
    []
  );
  if (!connected) {
    return <ConnectionNotice />;
  }
  return (
    <section className="flex flex-col gap-3 border-2 border-rule bg-card p-4">
      <h2 className="type-plate text-lg text-balance sm:text-xl">
        {simulated
          ? m.press_sim_retest({ count })
          : m.reports_retest_title({ count })}
      </h2>
      {simulated ? null : <TickRuler ref={ruler} />}
      <div>
        <Button variant="outline" size="lg" onClick={() => run("retest")}>
          {m.reports_retest_mouse()}
        </Button>
      </div>
    </section>
  );
};

export const Finished = ({ report }: { report: Report }) => {
  const reset = useTestStore((state) => state.reset);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const opinion = describeReport(report);
  const overall = overallVerdict(report);
  const counts = verdictCounts(report);
  const failed = stepsToRedo(
    report.results,
    report.controller.capabilities
  ).filter(({ kind }) => kind !== "rest");
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return (
    <main className="flex flex-1 flex-col">
      {/* Everything done with the controller in hand fits the first screen. */}
      <div className="grid border-b border-rule lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-start gap-6 p-4 sm:p-8">
          <h1
            ref={heading}
            tabIndex={-1}
            className="type-poster text-[clamp(2.5rem,5.4vw,5.5rem)] text-balance outline-none"
          >
            {opinion.headline}
          </h1>
          <Stamp
            hit
            size="lg"
            tone={overall.tone}
            detail={m.reports_approved_count({
              approved: counts.approved,
              total,
            })}
            className="m-2"
          >
            {overall.label}
          </Stamp>
          <SourceTag source={report.controller.source} />
        </div>
        <div className="flex flex-col justify-center gap-5 p-4 max-lg:pt-0 sm:p-8 lg:border-l lg:border-rule">
          {failed.length > 0 ? <Retest count={failed.length} /> : null}
          <SaveStatus report={report} />
          <div className="flex flex-wrap gap-3">
            <Link to="/press" className={ACTION}>
              {m.press_link_finished()}
            </Link>
            <Button variant="outline" size="lg" onClick={reset}>
              {m.reports_new_test()}
            </Button>
          </div>
        </div>
      </div>
      <div className="p-4 sm:p-8">
        <OpinionBody opinion={opinion} />
      </div>
    </main>
  );
};
