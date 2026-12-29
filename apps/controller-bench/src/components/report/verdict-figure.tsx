import {
  CalloutLabel,
  CalloutLine,
  CalloutLines,
  useCallouts,
} from "@lab/ui/components/manual/callout";
import type { CalloutSide } from "@lab/ui/components/manual/callout";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { InlineStamp, ToneMark } from "@lab/ui/components/manual/stamp";
import { cn } from "cn";

import { ControllerDrawing } from "@/components/controller-drawing";
import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Report, Verdict } from "@/diagnosis/contract";
import { isFault, verdictCounts } from "@/diagnosis/steps";
import { useCanvasSnapshot } from "@/hooks/use-canvas-snapshot";
import { PARTS, VERDICT_TONES, buttonName, sceneVerdicts } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { hasModel } from "@/scene/models";
import { useUiStore } from "@/stores/ui";

/** Past this the lines cross, and the list of inputs tells it better. */
const MAX_CALLOUTS = 5;
/** Left to right, in the order they appear in the drawing. */
const COLUMNS: CalloutSide[][] = [["left"], ["top", "bottom"], ["right"]];

/** The controller colored by result, with a callout on each part that failed. */
export const VerdictFigure = ({
  report,
  className,
}: {
  report: Report;
  className?: string;
}) => {
  const { model } = report.controller;
  const callouts = useCallouts();
  const { drawingRef, stageRef, update } = callouts;
  const verdicts = sceneVerdicts(report.results);
  const counts = verdictCounts(report);
  const failed = PARTS.flatMap((part) => {
    const verdict = verdicts[part.id];
    return verdict && isFault(verdict) ? [{ part, verdict }] : [];
  });
  const called =
    failed.length <= MAX_CALLOUTS
      ? COLUMNS.flatMap((sides) =>
          failed.filter(({ part }) => sides.includes(part.side))
        )
      : [];
  const theme = useUiStore((state) => state.theme);
  const snapshot = useCanvasSnapshot(
    drawingRef,
    `${theme} ${Object.values(verdicts).join(",")}`
  );

  return (
    <figure
      className={cn(
        "flex flex-col border border-rule print:break-inside-avoid",
        className
      )}
    >
      <div ref={stageRef} className="relative flex flex-1 flex-col paper-grid">
        <div
          ref={drawingRef}
          className="relative min-h-64 flex-1 sm:min-h-96 print:min-h-56"
        >
          <ControllerDrawing
            view="static"
            model={hasModel(model) ? model : "dualshock4"}
            verdicts={verdicts}
            explode={snapshot.explode}
            onAnchors={(anchors) => {
              update(anchors);
              snapshot.onFrame();
            }}
            className="print:hidden"
          />
          {snapshot.url ? (
            <img
              src={snapshot.url}
              alt=""
              data-print-ready={theme}
              className="absolute inset-0 hidden size-full object-contain print:block"
            />
          ) : null}
        </div>
        {called.length > 0 ? (
          <div className="relative z-10 flex flex-wrap justify-center gap-2 px-3 pb-3">
            {called.map(({ part, verdict }) => (
              <CalloutLabel
                key={part.id}
                id={part.id}
                side="bottom"
                position={part.position}
                reading={<ToneMark tone={VERDICT_TONES[verdict]} />}
              >
                {buttonName(part.button, model)}
              </CalloutLabel>
            ))}
          </div>
        ) : null}
        <CalloutLines api={callouts} className="print:hidden">
          {called.map(({ part }) => (
            <CalloutLine key={part.id} id={part.id} side="bottom" />
          ))}
        </CalloutLines>
      </div>
      <figcaption className="flex flex-col gap-2 border-t border-rule p-3">
        <FigureCaption figure="1">{m.reports_figure_result()}</FigureCaption>
        <ul className="flex flex-wrap gap-x-4 gap-y-1">
          {(Object.entries(counts) as [Verdict, number][])
            .filter(([, n]) => n > 0)
            .map(([verdict, n]) => (
              <li key={verdict}>
                <InlineStamp tone={VERDICT_TONES[verdict]}>
                  {VERDICT_LABELS[verdict]}: {n}
                </InlineStamp>
              </li>
            ))}
        </ul>
      </figcaption>
    </figure>
  );
};
