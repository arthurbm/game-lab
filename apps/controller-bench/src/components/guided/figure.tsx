import { FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { ButtonId, ControllerModel } from "@lab/controller/contract";
import {
  CalloutLabel,
  CalloutLine,
  CalloutLines,
  useCallouts,
} from "@lab/ui/components/manual/callout";
import { ToneMark } from "@lab/ui/components/manual/stamp";

import { ButtonPanel, PanelKey } from "@/components/bench/button-panel";
import { ControllerDrawing } from "@/components/controller-drawing";
import type { Results, Step } from "@/diagnosis/contract";
import {
  PARTS,
  VERDICT_TONES,
  sceneVerdicts,
  stepName,
  stepPart,
} from "@/lib/parts";
import { useTestStore } from "@/stores/test-session";

/** The 3D drawing with the camera on the part the test asks for. */
export const DrawingFigure = ({
  step,
  results,
  model,
}: {
  step: Step;
  results: Results;
  model: ControllerModel;
}) => {
  const callouts = useCallouts();
  const { drawingRef, stageRef, update } = callouts;
  const partId = stepPart(step);
  const part = PARTS.find(({ id }) =>
    partId === "touch-surface" ? id === "touchpad" : id === partId
  );
  // A part with no test yet keeps the drawing's color, not the "not tested" one.
  const testedVerdicts = Object.fromEntries(
    Object.entries(sceneVerdicts(results)).filter(
      ([, verdict]) => verdict !== "untested"
    )
  );
  return (
    <div ref={stageRef} className="relative flex min-h-0 flex-1 flex-col">
      <div ref={drawingRef} className="relative min-h-0 flex-1">
        <ControllerDrawing
          view="guided"
          model={model}
          target={partId}
          verdicts={testedVerdicts}
          onAnchors={update}
          // The camera comes close and crops the grips: the edge fades out.
          className="mask-b-from-85%"
        />
      </div>
      <div className="flex h-14 items-start justify-center max-sm:hidden">
        {part ? (
          <CalloutLabel
            id={partId ?? ""}
            side="bottom"
            position={part.position}
            active
            className="text-base"
          >
            {stepName(step, model)}
          </CalloutLabel>
        ) : null}
      </div>
      <CalloutLines api={callouts}>
        {partId ? (
          <CalloutLine key={partId} id={partId} side="bottom" active />
        ) : null}
      </CalloutLines>
    </div>
  );
};

/** The key that stands for the step on a panel with only buttons. */
const stepButton = (step: Step): ButtonId | null => {
  switch (step.kind) {
    case "rest": {
      return null;
    }
    case "button": {
      return step.button;
    }
    case "trigger": {
      return step.trigger;
    }
    case "stick": {
      return step.stick === "left" ? "l3" : "r3";
    }
    case "touchpad": {
      return "touchpad";
    }
    default: {
      return step satisfies never;
    }
  }
};

/** The button panel, for a controller without a drawing. */
export const PanelFigure = ({
  results,
  step,
  model,
}: {
  results: Results;
  step: Step;
  model: ControllerModel;
}) => {
  const buttons = useTestStore(
    (state) => (state.info?.capabilities ?? FULL_DUALSHOCK4).buttons
  );
  const target = stepButton(step);
  return (
    // The space at the bottom is for the verdict stamp.
    <div className="flex flex-1 flex-col justify-center p-4 pb-24 sm:p-8 sm:pb-48">
      <ButtonPanel
        buttons={buttons}
        renderKey={(button) => {
          const { verdict } = results.buttons[button];
          return (
            <PanelKey
              key={button}
              button={button}
              model={model}
              active={button === target}
              reading={
                verdict === "untested" ? null : (
                  <ToneMark tone={VERDICT_TONES[verdict]} />
                )
              }
            />
          );
        }}
      />
    </div>
  );
};
