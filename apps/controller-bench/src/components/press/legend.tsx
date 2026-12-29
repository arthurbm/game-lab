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
  return (
    <li className="flex gap-2">
      <ToneMark tone={VERDICT_TONES[verdict]} className="mt-1" />
      <span className="min-w-0">
        <strong className="font-semibold">
          {stepName(step, report.controller.model)}: {verdictName(verdict)}.
        </strong>{" "}
        {verdict === "untested" ? null : measurement(step, report.results)}
      </span>
    </li>
  );
};

const Entry = ({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children?: ReactNode;
}) => (
  <section className="flex flex-col gap-2 bg-background p-4">
    <h3 className="type-plate text-base">{title}</h3>
    <p className="max-w-prose text-base leading-relaxed">{text}</p>
    {children ? (
      <ul className="flex flex-col gap-1.5 text-base">{children}</ul>
    ) : null}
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
          title={m.press_legend_rosettes_title()}
          text={m.press_legend_rosette()}
        >
          {read({ kind: "stick", stick: "left" })}
          {read({ kind: "stick", stick: "right" })}
        </Entry>
        <Entry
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
          title={m.press_legend_braids_title()}
          text={m.press_legend_braid()}
        >
          {read({ kind: "trigger", trigger: "l2" })}
          {read({ kind: "trigger", trigger: "r2" })}
        </Entry>
        <Entry title={m.press_legend_wash_title()} text={m.press_legend_wash()}>
          {read({ kind: "touchpad" })}
        </Entry>
        <div className="grid lg:col-span-2">
          <Entry
            title={m.press_legend_background()}
            text={m.press_legend_background_text()}
          />
        </div>
      </div>
    </section>
  );
};
