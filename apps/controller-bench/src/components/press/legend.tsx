import { ToneMark } from "@lab/ui/components/manual/stamp";
import type { ReactNode } from "react";

import type { Report, Step } from "@/diagnosis/contract";
import { measurement } from "@/diagnosis/measurement";
import { reportSteps } from "@/diagnosis/steps";
import {
  VERDICT_TONES,
  stepKey,
  stepName,
  stepVerdict,
  verdictName,
} from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import type { Plate } from "@/press/plate";

const verdictOn = (step: Step, plate: Plate, report: Report) => {
  // The plate knows when a reading never reached the input.
  const area =
    step.kind === "stick"
      ? plate.sticks[step.stick]
      : { state: "drawn" as const };
  return area.state === "untested"
    ? "untested"
    : stepVerdict(step, report.results);
};

/** The same number as on the print. */
const FindingNumber = ({ children }: { children: number }) => (
  <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-primary-foreground">
    {children}
  </span>
);

const Reading = ({
  step,
  plate,
  report,
}: {
  step: Step;
  plate: Plate;
  report: Report;
}) => {
  const verdict = verdictOn(step, plate, report);
  const finding = plate.findings.find(
    (other) => stepKey(other.step) === stepKey(step)
  );
  return (
    <li className="flex gap-2">
      <ToneMark tone={VERDICT_TONES[verdict]} className="mt-1" />
      {finding ? <FindingNumber>{finding.number}</FindingNumber> : null}
      <span className="min-w-0">
        <strong className="font-semibold">
          {stepName(step, report.controller.model)}: {verdictName(verdict)}.
        </strong>{" "}
        {verdict === "untested" ? null : measurement(step, report.results)}
      </span>
    </li>
  );
};

export const PRINT_ID = "print";

type LegendArea = "background" | Exclude<Step["kind"], "rest">;

const legendId = (area: LegendArea) => `legend-${area}`;

const AREAS: { area: LegendArea; title: () => string }[] = [
  { area: "button", title: m.press_legend_perforation },
  { area: "stick", title: m.press_legend_rosettes_title },
  { area: "touchpad", title: m.press_legend_wash_title },
  { area: "trigger", title: m.press_legend_braids_title },
];

/** From each area of the print to its explanation, faults first in sight. */
export const LegendLinks = ({ plate }: { plate: Plate }) => (
  <nav aria-label={m.press_jump_title()} className="print:hidden">
    <p className="text-base font-semibold">{m.press_jump_title()}</p>
    <ul className="mt-1.5 flex flex-wrap gap-2">
      {AREAS.map(({ area, title }) => {
        const found = plate.findings.filter(({ step }) => step.kind === area);
        return (
          <li key={area}>
            <a
              href={`#${legendId(area)}`}
              className="flex min-h-11 items-center gap-1.5 border-2 border-rule bg-card px-3 text-base font-semibold hover:bg-accent"
            >
              {found.map(({ number }) => (
                <FindingNumber key={number}>{number}</FindingNumber>
              ))}
              {title()}
            </a>
          </li>
        );
      })}
    </ul>
  </nav>
);

const Entry = ({
  area,
  title,
  text,
  children,
}: {
  area: LegendArea;
  title: string;
  text: string;
  children?: ReactNode;
}) => (
  <section
    id={legendId(area)}
    // A jump lands here, and a screen reader goes on from here.
    tabIndex={-1}
    className="flex scroll-mt-4 flex-col gap-2 bg-background p-4 outline-none target:ring-3 target:ring-signal target:ring-inset"
  >
    <h3 className="type-plate text-base">{title}</h3>
    <p className="max-w-prose text-base leading-relaxed">{text}</p>
    {children ? (
      <ul className="flex flex-col gap-1.5 text-base">{children}</ul>
    ) : null}
    <a
      href={`#${PRINT_ID}`}
      className="mt-auto inline-flex min-h-11 items-center self-start text-base underline underline-offset-4 lg:hidden"
    >
      {m.press_jump_back()}
    </a>
  </section>
);

/** What each area of the print shows, with this controller's readings. */
export const Legend = ({ report, plate }: { report: Report; plate: Plate }) => {
  const read = (step: Step) => (
    <Reading key={stepKey(step)} step={step} plate={plate} report={report} />
  );
  const buttons = reportSteps(report.controller).filter(
    (step) =>
      step.kind === "button" && stepVerdict(step, report.results) !== "approved"
  );
  return (
    <section className="border-t border-rule p-4 sm:p-8 print:hidden">
      <h2 className="type-plate text-xl">{m.press_legend_title()}</h2>
      <p className="mt-1 max-w-prose text-base">{m.press_legend_intro()}</p>
      <div className="mt-4 grid gap-px border-2 border-rule bg-rule lg:grid-cols-2">
        <Entry
          area="stick"
          title={m.press_legend_rosettes_title()}
          text={m.press_legend_rosette()}
        >
          {read({ kind: "stick", stick: "left" })}
          {read({ kind: "stick", stick: "right" })}
        </Entry>
        <Entry
          area="button"
          title={m.press_legend_perforation()}
          text={m.press_legend_holes()}
        >
          {buttons.length > 0 ? (
            buttons.map(read)
          ) : (
            <li className="flex gap-2">
              <ToneMark tone="ok" className="mt-1" />
              {m.press_legend_all_answered()}
            </li>
          )}
        </Entry>
        <Entry
          area="trigger"
          title={m.press_legend_braids_title()}
          text={m.press_legend_braid()}
        >
          {read({ kind: "trigger", trigger: "l2" })}
          {read({ kind: "trigger", trigger: "r2" })}
        </Entry>
        <Entry
          area="touchpad"
          title={m.press_legend_wash_title()}
          text={m.press_legend_wash()}
        >
          {read({ kind: "touchpad" })}
        </Entry>
        <div className="grid lg:col-span-2">
          <Entry
            area="background"
            title={m.press_legend_background()}
            text={m.press_legend_background_text()}
          />
        </div>
      </div>
    </section>
  );
};
