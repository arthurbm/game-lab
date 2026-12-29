import type { ManualSource } from "@lab/controller/sources/manual";
import { Button } from "@lab/ui/components/button";
import { cn } from "cn";
import { useState } from "react";

import { ControllerDrawing } from "@/components/controller-drawing";
import { m } from "@/paraglide/messages.js";
import type { PartId } from "@/scene/contract";

import { StageKeys } from "./stage-keys";
import { StageReading } from "./stage-reading";

/**
 * The one controller of the page. It stays in view while the sections scroll by
 * and each section gives it a role. Visitors press and drag it directly.
 */
export const Stage = ({
  manual,
  isReal,
  focus,
  suspects,
  compact,
  className,
}: {
  manual: ManualSource;
  isReal: boolean;
  focus: PartId | null;
  suspects: PartId[];
  /** On phones, leaves room for the section below without moving the page. */
  compact: boolean;
  className?: string;
}) => {
  const [exploded, setExploded] = useState(false);
  return (
    <div className={cn("pointer-events-none", className)}>
      <div
        className={cn(
          "pointer-events-auto flex flex-col border-rule bg-background max-lg:border-y lg:h-full",
          "motion-safe:transition-[height] motion-safe:duration-300",
          compact ? "h-[26svh]" : "h-full"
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
          <StageReading watch={suspects[0] ?? null} />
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
          {isReal ? null : <StageKeys manual={manual} />}
        </div>
      </div>
    </div>
  );
};
