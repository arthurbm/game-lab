import type { ControllerModel } from "@lab/controller/contract";
import { CalloutLabel, CalloutLine } from "@lab/ui/components/manual/callout";
import { cn } from "cn";
import { useRef } from "react";

import { usePressed, usePresses } from "@/hooks/use-button-state";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { formatAxis } from "@/lib/format";
import { buttonName } from "@/lib/parts";
import type { Part } from "@/lib/parts";

/** The continuous value of a trigger or stick, written straight to the DOM. */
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

export const PartLabel = ({
  part,
  model,
  baseline,
  analog = false,
  className,
}: {
  part: Part;
  model: ControllerModel;
  baseline: number;
  /** Show the continuous value too, not just the count. */
  analog?: boolean;
  className?: string;
}) => {
  const active = usePressed(part.button);
  const presses = usePresses(part.button, baseline);
  return (
    <CalloutLabel
      id={part.id}
      side={part.side}
      position={part.position}
      active={active}
      className={cn("2xl:text-base", className)}
      reading={
        <>
          {analog ? (
            <>
              <AnalogReading part={part} />{" "}
            </>
          ) : null}
          <b className="font-semibold">×{presses}</b>
        </>
      }
    >
      {buttonName(part.button, model)}
    </CalloutLabel>
  );
};

export const PartLine = ({
  part,
  className,
}: {
  part: Part;
  className?: string;
}) => (
  <CalloutLine
    id={part.id}
    side={part.side}
    active={usePressed(part.button)}
    className={className}
  />
);

/** A row of the parts list, used when callouts do not fit around the drawing. */
export const PartRow = ({
  part,
  model,
  baseline,
}: {
  part: Part;
  model: ControllerModel;
  baseline: number;
}) => {
  const active = usePressed(part.button);
  const presses = usePresses(part.button, baseline);
  return (
    <li
      data-active={active || undefined}
      className="flex min-w-0 items-center gap-1.5 bg-background px-2 py-1.5 text-sm data-active:bg-signal data-active:text-signal-foreground"
    >
      <span className="w-[2ch] text-right type-reading text-xs">
        {part.position}
      </span>
      <span className="min-w-0 flex-1 font-semibold">
        {buttonName(part.button, model)}
      </span>
      <span className="type-reading text-xs">×{presses}</span>
    </li>
  );
};
