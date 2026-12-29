import { useControllerStore } from "@lab/controller/store";
import { Button, buttonVariants } from "@lab/ui/components/button";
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
import {
  checklistFor,
  countVerdicts,
  failedSteps,
  overallStamp,
} from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { useTestStore } from "@/stores/test-session";

const SaveStatus = ({ report }: { report: Report }) => {
  const saving = useTestStore((state) => state.saving);
  const save = useTestStore((state) => state.save);
  return (
    <div
      aria-live="polite"
      className="flex flex-wrap items-center gap-3 text-base"
    >
      {saving === "saved" ? (
        <>
          <p>{m.bench_guided_saved()}</p>
          <Link
            to="/reports/$id"
            params={{ id: report.id }}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            {m.bench_guided_open_report()}
          </Link>
        </>
      ) : null}
      {saving === "error" ? (
        <>
          <p className="font-semibold text-fault">
            {m.bench_guided_save_failed()}
          </p>
          <Button size="lg" onClick={save}>
            {m.bench_guided_save_retry()}
          </Button>
        </>
      ) : null}
      {saving === "saving" ? <p>{m.bench_guided_saving()}</p> : null}
    </div>
  );
};

/** Redo from the controller itself: hold any button. */
const Retest = ({ count }: { count: number }) => {
  const ruler = useRef<TickRulerHandle>(null);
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
        {m.bench_guided_retest({ count })}
      </h2>
      <TickRuler ref={ruler} />
      <div>
        <Button variant="outline" size="lg" onClick={() => run("retest")}>
          {m.bench_guided_retest_mouse()}
        </Button>
      </div>
    </section>
  );
};

export const Finished = ({ report }: { report: Report }) => {
  const reset = useTestStore((state) => state.reset);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const checklist = checklistFor(report.controller.capabilities);
  const overall = overallStamp(report.results, checklist);
  const counts = countVerdicts(report.results, checklist);
  const failed = failedSteps(report.results, checklist).filter(
    (step) => step.kind !== "rest"
  );

  return (
    <main className="flex flex-1 flex-col">
      {/* Everything done with the controller in hand fits on the first screen. */}
      <div className="grid border-b border-rule lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-start gap-6 p-4 sm:p-8">
          <h1
            ref={heading}
            tabIndex={-1}
            className="type-poster text-[clamp(2.5rem,5.4vw,5.5rem)] text-balance outline-none"
          >
            {report.opinion.headline}
          </h1>
          <Stamp
            hit
            size="lg"
            tone={overall.tone}
            detail={m.bench_guided_approved_count({
              approved: counts.approved,
              total: checklist.length,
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
          <div>
            <Button variant="outline" size="lg" onClick={reset}>
              {m.bench_guided_restart()}
            </Button>
          </div>
        </div>
      </div>
      <div className="p-4 sm:p-8">
        <OpinionBody opinion={report.opinion} />
      </div>
    </main>
  );
};
