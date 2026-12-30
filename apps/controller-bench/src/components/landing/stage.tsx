import type { ControllerInfo, StickId, Vec2 } from "@lab/controller/contract";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { cn } from "cn";
import { useEffect, useState } from "react";

import { ControllerDrawing } from "@/components/controller-drawing";
import { ControllerPicker } from "@/components/controller-picker";
import { m } from "@/paraglide/messages.js";
import type { PartId } from "@/scene/contract";
import { hasModel, sceneModel } from "@/scene/models";

import { StageKeys } from "./stage-keys";
import { StagePanel } from "./stage-panel";
import { StageReading } from "./stage-reading";
import { manual } from "./use-landing-source";

/** True once the visitor has moved anything on the drawing. */
const useTouched = () => {
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) {
      return;
    }
    return manual.onHand(() => setTouched(true));
  }, [touched]);
  return touched;
};

const useRealInfo = (isReal: boolean) => {
  const info = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info : null
  );
  return isReal ? info : null;
};

interface StageProps {
  model: SimulatedModel;
  onPick: (model: SimulatedModel) => void;
  isReal: boolean;
  focus: PartId | null;
  suspects: PartId[];
  /** Small and pinned on a phone: only the drawing and its reading. */
  compact: boolean;
}

const StageBar = ({
  name,
  isReal,
  watch,
  compact,
  children,
}: {
  name?: string;
  isReal: boolean;
  watch: PartId | null;
  compact: boolean;
  children?: React.ReactNode;
}) => (
  <div
    className={cn(
      "flex items-center gap-2 border-b border-rule px-3 sm:gap-3 sm:px-4",
      compact ? "min-h-9" : "min-h-11 lg:min-h-12"
    )}
  >
    <span
      title={isReal ? undefined : m.shell_simulation_note()}
      className={cn(
        "shrink-0 border-2 border-rule px-1.5 py-0.5 text-xs font-semibold",
        isReal ? "bg-card" : "bg-signal text-signal-foreground"
      )}
    >
      {isReal ? m.landing_stage_live() : m.landing_stage_simulated()}
    </span>
    <StageReading watch={watch} name={name} />
    {children}
  </div>
);

/** Which controller is on the stage: the visitor's, or one of the five. */
const StageController = ({
  real,
  model,
  onPick,
}: {
  real: ControllerInfo | null;
  model: SimulatedModel;
  onPick: (model: SimulatedModel) => void;
}) => (
  <div className="border-b border-rule">
    {real ? (
      <p className="flex min-h-11 items-center px-3 text-sm sm:px-4">
        {real.modelGuessed
          ? m.shell_model_guessed()
          : `${m.landing_stage_yours()}: ${sceneModel(real.model)?.name ?? real.name}`}
      </p>
    ) : (
      <ControllerPicker
        name="stage-model"
        legend={m.landing_stage_pick()}
        value={model}
        onPick={onPick}
        className="grid-cols-5"
      />
    )}
  </div>
);

const moveStick = (stick: StickId, position: Vec2 | null) =>
  manual.moveStick(stick, position?.x ?? 0, position?.y ?? 0);
/** What makes the drawing answer to a hand. A real controller answers alone. */
const GESTURES = {
  onPartPress: manual.press,
  onStickMove: moveStick,
  onTriggerMove: manual.setTrigger,
};

/** Its own strip on a phone, so it never covers the controller. */
const Hint = () => (
  <p
    className={cn(
      "flex min-h-9 items-center justify-center border-t border-rule bg-signal px-2.5 text-sm font-semibold text-signal-foreground",
      "lg:pointer-events-none lg:absolute lg:inset-x-0 lg:top-5 lg:mx-auto lg:min-h-0 lg:w-fit lg:border-2 lg:py-1 lg:text-base",
      // The strip keeps its place: the drawing must not jump under a finger.
      useTouched() && "invisible"
    )}
  >
    {m.landing_stage_hint()}
  </p>
);

/**
 * The one controller of the page. It is there from the title to the report, and
 * each section gives it a role. Visitors press and drag it directly.
 */
export const Stage = ({
  model,
  onPick,
  isReal,
  focus,
  suspects,
  compact,
}: StageProps) => {
  const [exploded, setExploded] = useState(false);
  const real = useRealInfo(isReal);
  const drawn = real?.model ?? model;
  const hasDrawing = hasModel(drawn);
  return (
    <div className="flex size-full flex-col bg-background">
      <StageBar
        name={sceneModel(drawn)?.name}
        isReal={isReal}
        watch={suspects[0] ?? null}
        compact={compact}
      >
        {hasDrawing && !compact ? (
          <Button
            variant="outline"
            aria-pressed={exploded}
            className="ml-auto aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            onClick={() => setExploded((value) => !value)}
          >
            {m.landing_stage_explode()}
          </Button>
        ) : null}
      </StageBar>
      {compact ? null : (
        <StageController real={real} model={model} onPick={onPick} />
      )}
      <div className="relative min-h-0 flex-1 paper-grid">
        {real && !hasDrawing ? <StagePanel info={real} /> : null}
        {hasDrawing ? (
          <ControllerDrawing
            view="live"
            model={drawn}
            focus={focus}
            suspects={suspects}
            explode={exploded && !compact ? 1 : 0}
            {...(isReal ? undefined : GESTURES)}
          />
        ) : null}
        {isReal ? null : (
          <StageKeys manual={manual} model={model} compact={compact} />
        )}
        {isReal || compact ? null : (
          <div className="max-lg:hidden">
            <Hint />
          </div>
        )}
      </div>
      {isReal || compact ? null : (
        <div className="lg:hidden">
          <Hint />
        </div>
      )}
    </div>
  );
};
