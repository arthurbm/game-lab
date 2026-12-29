import { useControllerStore } from "@lab/controller/store";
import { CalloutLabel, CalloutLine } from "@lab/ui/components/manual/callout";
import { formatAxis } from "@lab/ui/components/manual/stick-plot";
import { cn } from "cn";
import { useRef } from "react";

import { useControllerFrame } from "@/hooks/use-controller-frame";
import type { Part } from "@/lib/parts";

/** Só muda quando o botão muda, não a cada frame. */
const usePressed = (part: Part) =>
  useControllerStore((state) => state.frame.buttons[part.button]);

const usePresses = (part: Part, baseline: number) => {
  const total = useControllerStore((state) => state.frame.presses[part.button]);
  // Leitura reaberta recomeça do zero: a marca antiga deixa de valer.
  return total >= baseline ? total - baseline : total;
};

/** Valor contínuo de gatilho ou analógico, escrito direto no DOM. */
const AnalogReading = ({ part }: { part: Part }) => {
  const ref = useRef<HTMLSpanElement>(null);
  useControllerFrame((frame) => {
    if (!ref.current) {
      return;
    }
    if (part.id === "l2" || part.id === "r2") {
      ref.current.textContent = `${Math.round(frame.triggers[part.id] * 100)}%`;
    } else {
      const { x, y } =
        frame.sticks[part.id === "stick-left" ? "left" : "right"];
      ref.current.textContent = `${formatAxis(x)} ${formatAxis(y)}`;
    }
  });
  return <span ref={ref} />;
};

const ANALOG = new Set(["l2", "r2", "stick-left", "stick-right"]);

export const PartLabel = ({
  part,
  baseline,
  className,
}: {
  part: Part;
  baseline: number;
  className?: string;
}) => {
  const active = usePressed(part);
  const presses = usePresses(part, baseline);
  return (
    <CalloutLabel
      id={part.id}
      side={part.side}
      position={part.position}
      active={active}
      className={cn("2xl:text-base", className)}
      reading={
        <>
          {ANALOG.has(part.id) ? (
            <>
              <AnalogReading part={part} />{" "}
            </>
          ) : null}
          <b className="font-semibold">×{presses}</b>
        </>
      }
    >
      {part.name}
    </CalloutLabel>
  );
};

export const PartLine = ({ part }: { part: Part }) => (
  <CalloutLine id={part.id} side={part.side} active={usePressed(part)} />
);

/** Linha da relação de peças, usada quando não cabem chamadas em volta. */
export const PartRow = ({
  part,
  baseline,
}: {
  part: Part;
  baseline: number;
}) => {
  const active = usePressed(part);
  const presses = usePresses(part, baseline);
  return (
    <li
      data-active={active || undefined}
      className="flex min-w-0 items-center gap-1.5 bg-background px-2 py-1.5 text-sm data-active:bg-signal data-active:text-signal-foreground"
    >
      <span className="w-[2ch] text-right type-reading text-xs">
        {part.position}
      </span>
      <span className="min-w-0 flex-1 font-semibold">{part.name}</span>
      <span className="type-reading text-xs">×{presses}</span>
    </li>
  );
};
