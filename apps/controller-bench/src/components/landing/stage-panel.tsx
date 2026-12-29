import type { ButtonId, ControllerInfo } from "@lab/controller/contract";
import { StickPlot } from "@lab/ui/components/manual/stick-plot";
import type { StickPlotHandle } from "@lab/ui/components/manual/stick-plot";
import { useRef } from "react";

import { usePressed } from "@/hooks/use-button-state";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { decimalMark, shortName } from "@/lib/format";
import { buttonName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

const Key = ({ button }: { button: ButtonId }) => {
  const pressed = usePressed(button);
  return (
    <li
      data-active={pressed || undefined}
      className="border-2 border-rule bg-card px-2 py-1 text-sm leading-tight font-semibold data-active:bg-signal data-active:text-signal-foreground"
    >
      {buttonName(button, "unknown")}
    </li>
  );
};

/** For a real controller without a drawing: the same readings, in two dimensions. */
export const StagePanel = ({ info }: { info: ControllerInfo }) => {
  const { buttons, sticks = ["left", "right"] } = info.capabilities;
  const left = useRef<StickPlotHandle>(null);
  const right = useRef<StickPlotHandle>(null);
  useControllerFrame((frame) => {
    left.current?.push(frame.sticks.left.x, frame.sticks.left.y);
    right.current?.push(frame.sticks.right.x, frame.sticks.right.y);
  });
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto p-3 sm:gap-6 sm:p-6">
      <p className="type-plate text-lg wrap-anywhere sm:text-2xl">
        {shortName(info.name)}
      </p>
      <div className="flex w-full max-w-lg justify-center gap-4 *:max-w-28 sm:*:max-w-40">
        {sticks.includes("left") ? (
          <StickPlot
            ref={left}
            label={m.bench_left_short()}
            decimalMark={decimalMark()}
          />
        ) : null}
        {sticks.includes("right") ? (
          <StickPlot
            ref={right}
            label={m.bench_right_short()}
            decimalMark={decimalMark()}
          />
        ) : null}
      </div>
      <ul className="flex max-w-xl flex-wrap justify-center gap-1.5">
        {buttons.map((button) => (
          <Key key={button} button={button} />
        ))}
      </ul>
      <p className="max-w-prose text-center text-sm text-balance">
        {buttons.length > 0
          ? m.landing_stage_unnamed()
          : m.landing_stage_unread()}
      </p>
    </div>
  );
};
