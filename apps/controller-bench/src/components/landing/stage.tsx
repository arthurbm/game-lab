import type { ControllerFrame } from "@lab/controller/contract";
import type { ManualSource } from "@lab/controller/sources/manual";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { cn } from "cn";
import { useEffect, useState } from "react";

import { ControllerDrawing } from "@/components/controller-drawing";
import { PARTS, buttonName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import type { PartId } from "@/scene/contract";

const pressedPart = (frame: ControllerFrame, before: ControllerFrame) =>
  PARTS.find(({ button }) => frame.presses[button] > before.presses[button]);

/** The last input used, in words. Changes on a press, not on every frame. */
const useLastInput = () => {
  const [last, setLast] = useState<{ name: string; count: number } | null>(
    null
  );
  useEffect(
    () =>
      useControllerStore.subscribe(({ connection, frame }, previous) => {
        // The first frame of a source counts presses from before this page.
        if (frame === previous.frame || previous.frame.t === 0) {
          return;
        }
        const part = pressedPart(frame, previous.frame);
        if (part && connection.status === "connected") {
          setLast({
            count: frame.presses[part.button],
            name: buttonName(part.button, connection.info.model),
          });
        }
      }),
    []
  );
  return last;
};

const Reading = () => {
  const last = useLastInput();
  return (
    <p className="min-w-0 truncate type-reading text-sm">
      {last ? `${last.name} ×${last.count}` : m.landing_stage_idle()}
    </p>
  );
};

/**
 * The one controller of the page. It stays in view while the sections scroll by
 * and each section gives it a role. Visitors press and drag it directly.
 */
export const Stage = ({
  manual,
  isReal,
  focus,
  suspects,
  className,
}: {
  manual: ManualSource;
  isReal: boolean;
  focus: PartId | null;
  suspects: PartId[];
  className?: string;
}) => {
  const [exploded, setExploded] = useState(false);
  return (
    <div
      className={cn(
        "flex flex-col border-rule bg-background max-lg:border-y",
        className
      )}
    >
      <div className="flex min-h-12 items-center gap-3 border-b border-rule px-3 sm:px-4">
        <span
          title={isReal ? undefined : m.shell_simulation_note()}
          className={cn(
            "shrink-0 border-2 border-rule px-1.5 py-0.5 text-xs font-semibold",
            isReal ? "bg-card" : "bg-signal text-signal-foreground"
          )}
        >
          {isReal ? m.landing_stage_live() : m.landing_stage_simulated()}
        </span>
        <Reading />
        <Button
          variant="outline"
          aria-pressed={exploded}
          className="ml-auto aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          onClick={() => setExploded((value) => !value)}
        >
          {m.landing_stage_explode()}
        </Button>
      </div>
      <div className="relative min-h-0 flex-1 paper-grid">
        <ControllerDrawing
          view="live"
          focus={focus}
          suspects={suspects}
          explode={exploded ? 1 : 0}
          onPartPress={isReal ? undefined : manual.press}
          onStickMove={
            isReal
              ? undefined
              : (stick, position) =>
                  manual.moveStick(stick, position?.x ?? 0, position?.y ?? 0)
          }
          onTriggerMove={isReal ? undefined : manual.setTrigger}
        />
      </div>
    </div>
  );
};
