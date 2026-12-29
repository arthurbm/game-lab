import type { SimulatedFault } from "@lab/controller/sources/faults";
import {
  simulatedFaults,
  simulatedInfo,
} from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { buttonVariants } from "@lab/ui/components/button";
import { Stamp, ToneMark } from "@lab/ui/components/manual/stamp";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Suspense, lazy, useEffect, useState } from "react";

import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import type { Finding } from "@/diagnosis/describe";
import { overallVerdict, readableSteps } from "@/diagnosis/steps";
import { demonstrate } from "@/hooks/use-demonstration";
import {
  VERDICT_TONES,
  buttonName,
  stepKey,
  stepName,
  stepVerdict,
  verdictName,
} from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import { example } from "./sample-reports";
import { runSimulatedTest } from "./simulated-test";

const FaultEngraving = lazy(() => import("./fault-engraving"));

const FAULTS: Record<
  Exclude<SimulatedFault, "dead-ps-button">,
  () => string
> = {
  "bouncing-button": m.landing_fault_bouncing_button,
  none: m.landing_fault_none,
  "stick-drift": m.landing_fault_stick_drift,
  "sticky-trigger": m.landing_fault_sticky_trigger,
};

/** One input gets its mark at a time, fast enough not to be waited for. */
const MARK_MS = 55;

const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How many inputs already have their mark. */
const useMarks = (report: Report, total: number, written: boolean) => {
  const [marks, setMarks] = useState({ count: 0, report });
  // A new report starts from a blank sheet, in the same render.
  const count = marks.report === report ? marks.count : 0;
  useEffect(() => {
    if (written) {
      return;
    }
    // By the clock, so a slow device skips marks instead of falling behind.
    const start = performance.now() - (prefersStill() ? total * MARK_MS : 0);
    const timer = setInterval(() => {
      const elapsed = performance.now() - start;
      const marked = Math.min(total, Math.floor(elapsed / MARK_MS));
      setMarks({ count: marked, report });
      if (marked >= total) {
        clearInterval(timer);
      }
    }, MARK_MS);
    return () => clearInterval(timer);
  }, [report, total, written]);
  return written ? total : count;
};

/** Faults first. A clean report has only its approval to show. */
const evidence = (findings: Finding[]) => {
  const faults = findings.filter(
    ({ severity }) => severity === "fault" || severity === "attention"
  );
  return faults.length > 0 ? faults : findings.slice(0, 1);
};

/** Every input of the sheet. The first `marks` already have their result. */
const Sheet = ({ report, marks }: { report: Report; marks: number }) => (
  <ol className="grid grid-cols-2 gap-x-4 p-4 text-sm sm:grid-cols-3 sm:p-6">
    {readableSteps(report.controller).map((step, index) => {
      const verdict = stepVerdict(step, report.results);
      const marked = index < marks;
      return (
        <li
          key={stepKey(step)}
          className="flex min-h-8 items-center gap-2 border-b border-border"
        >
          <span className="flex size-4 shrink-0">
            {marked ? <ToneMark tone={VERDICT_TONES[verdict]} /> : null}
          </span>
          <span
            className={cn(
              "min-w-0 truncate",
              marked && verdict !== "approved" && "font-bold"
            )}
          >
            {stepName(step, report.controller.model)}
            {marked ? (
              <span className="sr-only">: {verdictName(verdict)}</span>
            ) : null}
          </span>
        </li>
      );
    })}
  </ol>
);

const Findings = ({
  report,
  fault,
  model,
}: {
  report: Report;
  fault: SimulatedFault;
  model: SimulatedModel;
}) => {
  const { causes, findings, headline } = describeReport(report);
  const { label, tone } = overallVerdict(report);
  return (
    <div className="flex flex-col items-start gap-5 p-4 sm:p-6">
      <Stamp hit size="lg" tone={tone} className="m-1">
        {label}
      </Stamp>
      <p className="type-plate text-xl text-balance sm:text-2xl">{headline}</p>
      <ul className="flex flex-col gap-2 text-base">
        {evidence(findings).map(({ severity, text }) => (
          <li key={text} className="flex gap-2">
            <ToneMark
              tone={severity === "info" ? "untested" : severity}
              className="mt-1"
            />
            {text}
          </li>
        ))}
      </ul>
      {causes.length > 0 ? (
        <div>
          <h3 className="type-plate text-base">{m.landing_fault_cause()}</h3>
          <p className="mt-1 max-w-prose text-base">{causes[0]}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Link
          to="/test"
          onClick={() => demonstrate(fault, model)}
          className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
        >
          {m.landing_fault_step()}
        </Link>
        {fault === "none" ? null : (
          <p className="text-base">{m.landing_fault_try()}</p>
        )}
      </div>
    </div>
  );
};

export interface Pick {
  fault: SimulatedFault;
  model: SimulatedModel;
  report: Report;
  /** The one the page opens with: already written, and nobody chose it. */
  isExample: boolean;
}

export const examplePick = (model: SimulatedModel): Pick => ({
  fault: "stick-drift",
  isExample: true,
  model,
  report: example(model),
});

/** The whole test again, on this controller, with this fault. */
export const pickFault = (
  fault: SimulatedFault,
  model: SimulatedModel
): Pick => {
  const possible = simulatedFaults(simulatedInfo(model).capabilities);
  const kept = possible.includes(fault) ? fault : "stick-drift";
  return {
    fault: kept,
    isExample: false,
    model,
    report: runSimulatedTest(kept, model),
  };
};

const EXPANDABLE =
  "cursor-pointer px-4 py-3 text-base font-semibold hover:bg-accent focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring sm:px-6";

/** The visitor picks a fault and the real engine finds it. */
export const FaultBlock = ({
  picked,
  onPick,
  onWritten,
}: {
  picked: Pick;
  onPick: (fault: SimulatedFault) => void;
  /** Whether the report on the sheet is complete. */
  onWritten: (written: boolean) => void;
}) => {
  const { fault, isExample, model, report } = picked;
  const total = readableSteps(report.controller).length;
  const marks = useMarks(report, total, isExample);
  const finished = marks >= total;
  const [engraved, setEngraved] = useState(false);

  useEffect(() => {
    onWritten(finished);
  }, [finished, onWritten]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h3 className="type-plate text-xl sm:text-2xl">
          {m.landing_say_title()}
        </h3>
        <p className="max-w-prose text-base leading-relaxed">
          {m.landing_say_text()}
        </p>
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">
          {m.landing_fault_pick()}
        </legend>
        {simulatedFaults(simulatedInfo(model).capabilities).map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center border-2 border-rule bg-card px-3 text-base leading-tight font-semibold hover:bg-accent has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name="fault"
              value={option}
              checked={fault === option}
              onChange={() => onPick(option)}
              className="sr-only"
            />
            {option === "dead-ps-button"
              ? m.landing_fault_dead_button({ button: buttonName("ps", model) })
              : FAULTS[option]()}
          </label>
        ))}
      </fieldset>
      <div className="border-2 border-rule bg-card">
        <div aria-live="polite">
          {finished ? (
            <Findings report={report} fault={fault} model={model} />
          ) : null}
        </div>
        {finished ? (
          <>
            <details className="border-t-2 border-rule">
              <summary className={EXPANDABLE}>{m.landing_fault_all()}</summary>
              <Sheet report={report} marks={marks} />
            </details>
            <details
              className="border-t-2 border-rule"
              onToggle={(event) => setEngraved(event.currentTarget.open)}
            >
              <summary className={EXPANDABLE}>
                {m.landing_say_engraving()}
              </summary>
              <div className="flex flex-col items-center gap-4 border-t border-rule paper-grid p-4 sm:p-6">
                {/* The box keeps the print's proportions while it loads. */}
                <div className="aspect-[10/13] w-full max-w-80">
                  {engraved ? (
                    <Suspense fallback={null}>
                      <FaultEngraving report={report} />
                    </Suspense>
                  ) : null}
                </div>
                <Link
                  to="/press"
                  className={cn(
                    buttonVariants({ size: "lg", variant: "outline" })
                  )}
                >
                  {m.landing_press_action()}
                </Link>
              </div>
            </details>
          </>
        ) : (
          <Sheet report={report} marks={marks} />
        )}
      </div>
    </div>
  );
};
