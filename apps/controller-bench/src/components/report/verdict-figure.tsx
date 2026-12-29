import {
  CalloutLabel,
  CalloutLine,
  CalloutLines,
  useCallouts,
} from "@lab/ui/components/manual/callout";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { InlineStamp, ToneMark } from "@lab/ui/components/manual/stamp";
import { cn } from "cn";

import { ControllerDrawing } from "@/components/controller-drawing";
import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Results, Verdict } from "@/diagnosis/contract";
import { useCanvasSnapshot } from "@/hooks/use-canvas-snapshot";
import {
  PARTS,
  VERDICT_TONES,
  buttonName,
  countVerdicts,
  sceneVerdicts,
} from "@/lib/parts";
import { useUiStore } from "@/stores/ui";

/** Acima disto as linhas se cruzam: a relação de entradas conta melhor. */
const MAX_CALLOUTS = 5;
/** Da esquerda para a direita, na ordem em que aparecem no desenho. */
const ORDER = { left: 0, top: 1, bottom: 1, right: 2 };

/** O controle colorido pelo resultado, com chamada em cada peça que falhou. */
export const VerdictFigure = ({
  results,
  className,
}: {
  results: Results;
  className?: string;
}) => {
  const callouts = useCallouts();
  const verdicts = sceneVerdicts(results);
  const counts = countVerdicts(results);
  const failed = PARTS.flatMap((part) => {
    const verdict = verdicts[part.id];
    return verdict && verdict !== "approved" && verdict !== "untested"
      ? [{ part, verdict }]
      : [];
  });
  const called =
    failed.length <= MAX_CALLOUTS
      ? failed.sort((a, b) => ORDER[a.part.side] - ORDER[b.part.side])
      : [];
  const theme = useUiStore((state) => state.theme);
  const snapshot = useCanvasSnapshot(
    callouts.drawingRef,
    `${theme} ${Object.values(verdicts).join(",")}`
  );

  return (
    <figure
      className={cn(
        "flex flex-col border border-rule print:break-inside-avoid",
        className
      )}
    >
      <div
        ref={callouts.stageRef}
        className="relative flex flex-1 flex-col paper-grid"
      >
        <div
          ref={callouts.drawingRef}
          className="relative h-64 flex-1 sm:min-h-96 print:min-h-56"
        >
          <ControllerDrawing
            view="static"
            verdicts={verdicts}
            explode={snapshot.explode}
            onAnchors={(anchors) => {
              callouts.update(anchors);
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
                {buttonName(part.button)}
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
        <FigureCaption figure="1">Resultado em cada peça</FigureCaption>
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
