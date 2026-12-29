import { Button } from "@lab/ui/components/button";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { useState } from "react";

import { ControllerDrawing } from "@/components/controller-drawing";
import type { Report } from "@/diagnosis/contract";
import { suspectParts } from "@/diagnosis/describe";
import { formatList } from "@/diagnosis/format";
import { isCalibrated, isFault, readableSteps } from "@/diagnosis/steps";
import { sceneVerdicts, stepName, stepVerdict } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

/**
 * Where the suspect parts are, with the controller taken apart. This is the only
 * place that decides how a suspect is shown: today it is the verdict color on the
 * exploded view.
 */
export const SuspectFigure = ({ report }: { report: Report }) => {
  const [open, setOpen] = useState(true);
  const suspects = suspectParts(report);
  if (suspects.length === 0) {
    return null;
  }
  const verdicts = sceneVerdicts(report.results);
  const { model } = report.controller;
  const names = readableSteps(report.controller)
    .filter((step) => isFault(stepVerdict(step, report.results)))
    .map((step) => stepName(step, model));

  return (
    <section className="print:hidden">
      <h2 className="type-plate text-lg">{m.reports_figure_suspect_title()}</h2>
      <figure className="mt-2 border border-rule">
        <div className="relative h-72 paper-grid sm:h-112">
          <ControllerDrawing
            view="static"
            explode={open ? 1 : 0}
            verdicts={Object.fromEntries(
              suspects.map((part) => [part, verdicts[part]])
            )}
          />
        </div>
        <figcaption className="flex flex-wrap items-center justify-between gap-3 border-t border-rule p-3">
          <div className="flex min-w-0 flex-col gap-1">
            <FigureCaption figure="2">
              {m.reports_figure_suspect()}: {formatList(names)}
            </FigureCaption>
            {isCalibrated(model) ? null : (
              <p className="text-sm">{m.reports_figure_reference()}</p>
            )}
          </div>
          <Button
            variant="outline"
            size="lg"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? m.reports_assemble() : m.reports_explode()}
          </Button>
        </figcaption>
      </figure>
    </section>
  );
};
