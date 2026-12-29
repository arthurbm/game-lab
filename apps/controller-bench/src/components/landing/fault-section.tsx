import { simulate } from "@lab/controller/browser-manager";
import { SIMULATED_FAULTS } from "@lab/controller/sources/faults";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import { buttonVariants } from "@lab/ui/components/button";
import { Stamp, ToneMark } from "@lab/ui/components/manual/stamp";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { Suspense, lazy, useEffect, useState } from "react";

import type { Report } from "@/diagnosis/contract";
import { describeReport } from "@/diagnosis/describe";
import type { Finding } from "@/diagnosis/describe";
import { overallVerdict, readableSteps } from "@/diagnosis/steps";
import {
  VERDICT_TONES,
  stepKey,
  stepName,
  stepVerdict,
  verdictName,
} from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";
import { runSimulatedTest } from "./simulated-test";

const FaultEngraving = lazy(() => import("./fault-engraving"));

const FAULTS: Record<SimulatedFault, () => string> = {
  "bouncing-button": m.landing_fault_bouncing_button,
  "dead-ps-button": m.landing_fault_dead_ps_button,
  none: m.landing_fault_none,
  "stick-drift": m.landing_fault_stick_drift,
  "sticky-trigger": m.landing_fault_sticky_trigger,
};

/** One input gets its mark at a time, fast enough not to be waited for. */
const MARK_MS = 55;

const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How many inputs already have their mark. */
const useMarks = (report: Report | null, total: number) => {
  const [marks, setMarks] = useState({ count: 0, report });
  // A new report starts from a blank sheet, in the same render.
  const count = marks.report === report ? marks.count : 0;
  useEffect(() => {
    if (!report) {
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
  }, [report, total]);
  return count;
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
            {stepName(step)}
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
}: {
  report: Report;
  fault: SimulatedFault;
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
          onClick={() => simulate(fault)}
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

/** The visitor picks a fault and the real engine finds it. */
export const FaultSection = ({
  onDiagnosed,
  onPick,
  className,
}: {
  /** The finished report, or null while it is being written. */
  onDiagnosed: (report: Report | null) => void;
  onPick: (fault: SimulatedFault) => void;
  className?: string;
}) => {
  const [picked, setPicked] = useState<{
    fault: SimulatedFault;
    report: Report;
  } | null>(null);
  const report = picked?.report ?? null;
  const steps = report ? readableSteps(report.controller) : [];
  const marks = useMarks(report, steps.length);
  const finished = report !== null && marks >= steps.length;

  useEffect(() => {
    onDiagnosed(finished ? report : null);
  }, [finished, onDiagnosed, report]);

  const pick = (fault: SimulatedFault) => {
    setPicked({ fault, report: runSimulatedTest(fault) });
    onPick(fault);
  };

  return (
    <LandingSection
      id="fault"
      figure="3"
      caption={m.landing_fault_sheet()}
      title={m.landing_fault_title()}
      className={className}
    >
      <p className="max-w-prose text-lg leading-relaxed">
        {m.landing_fault_text()}
      </p>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">
          {m.landing_fault_pick()}
        </legend>
        {SIMULATED_FAULTS.map((fault) => (
          <label
            key={fault}
            className="flex min-h-11 cursor-pointer items-center border-2 border-rule bg-card px-3 text-base font-semibold hover:bg-accent has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring"
          >
            <input
              type="radio"
              name="fault"
              value={fault}
              checked={picked?.fault === fault}
              onChange={() => pick(fault)}
              className="sr-only"
            />
            {FAULTS[fault]()}
          </label>
        ))}
      </fieldset>
      <div className="border-2 border-rule bg-card">
        {report ? null : (
          <p className="flex min-h-40 items-center justify-center paper-grid p-6 text-center text-base">
            {m.landing_fault_empty()}
          </p>
        )}
        <div aria-live="polite">
          {finished && picked ? (
            <Findings report={picked.report} fault={picked.fault} />
          ) : null}
        </div>
        {report && !finished ? <Sheet report={report} marks={marks} /> : null}
        {report && finished ? (
          <div className="grid items-center gap-5 border-t-2 border-rule paper-grid p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:p-6">
            {/* The box keeps the print's proportions while it loads. */}
            <div className="mx-auto aspect-[10/13] w-full max-w-72">
              <Suspense fallback={null}>
                <FaultEngraving report={report} />
              </Suspense>
            </div>
            <div className="flex flex-col items-start gap-3">
              <h3 className="type-plate text-lg text-balance">
                {m.landing_press_title()}
              </h3>
              <p className="text-base">{m.landing_press_text()}</p>
              <Link
                to="/press"
                className={cn(
                  buttonVariants({ size: "lg", variant: "outline" })
                )}
              >
                {m.landing_press_action()}
              </Link>
            </div>
          </div>
        ) : null}
        {report && finished ? (
          <details className="border-t-2 border-rule">
            <summary className="cursor-pointer px-4 py-3 text-base font-semibold hover:bg-accent sm:px-6">
              {m.landing_fault_all()}
            </summary>
            <Sheet report={report} marks={marks} />
          </details>
        ) : null}
      </div>
    </LandingSection>
  );
};
