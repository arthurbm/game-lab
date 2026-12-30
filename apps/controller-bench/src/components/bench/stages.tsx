import type {
  ButtonId,
  Capabilities,
  ControllerInfo,
  ControllerModel,
} from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import {
  CalloutLabel,
  CalloutLine,
  CalloutLines,
  useCallouts,
} from "@lab/ui/components/manual/callout";
import { useEffect, useState } from "react";

import { ControllerDrawing } from "@/components/controller-drawing";
import { SourceTag } from "@/components/source-tag";
import { shortName } from "@/lib/format";
import { PARTS, buttonName } from "@/lib/parts";
import type { Part } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import { ButtonPanel, LivePanelKey } from "./button-panel";
import { PartLabel, PartLine, PartRow } from "./part-callout";

type Counts = Record<ButtonId, number>;

/** The last part pressed, for the single callout on narrow screens. */
const useLastPressed = () => {
  const [last, setLast] = useState<Part | null>(null);
  useEffect(
    () =>
      useControllerStore.subscribe(({ frame }, { frame: before }) => {
        if (frame === before) {
          return;
        }
        for (const part of PARTS) {
          if (frame.buttons[part.button] && !before.buttons[part.button]) {
            setLast(part);
          }
        }
      }),
    []
  );
  return last;
};

const isAnalog = (part: Part, { analogTriggers }: Capabilities) =>
  part.id.startsWith("stick-") ||
  (analogTriggers && (part.id === "l2" || part.id === "r2"));

/** The 3D drawing with a callout for every part this source can read. */
export const DrawingStage = ({
  model,
  capabilities,
  baseline,
  explode,
  followMotion,
}: {
  model: ControllerModel;
  capabilities: Capabilities;
  baseline: Counts;
  explode: number;
  followMotion: boolean;
}) => {
  const callouts = useCallouts();
  const { drawingRef, stageRef, update } = callouts;
  const last = useLastPressed();
  const parts = PARTS.filter((part) =>
    capabilities.buttons.includes(part.button)
  );
  const labels = (side: Part["side"], className?: string) =>
    parts
      .filter((part) => part.side === side)
      .map((part) => (
        <PartLabel
          key={part.id}
          part={part}
          model={model}
          baseline={baseline[part.button]}
          analog={isAnalog(part, capabilities)}
          className={className}
        />
      ));

  return (
    <>
      <div
        ref={stageRef}
        className="relative flex flex-1 flex-col border-b border-rule paper-grid"
      >
        <div className="grid flex-1 grid-cols-1 lg:min-h-[29rem] lg:grid-cols-[13.5rem_minmax(0,1fr)_13.5rem] xl:grid-cols-[15rem_minmax(0,1fr)_15rem] 2xl:grid-cols-[18rem_minmax(0,1fr)_18rem]">
          <div className="hidden flex-col justify-between gap-1 py-5 pl-4 lg:flex">
            {labels("left")}
          </div>
          <div className="flex min-w-0 flex-col items-center lg:py-5">
            {labels("top", "z-10 hidden w-44 lg:flex")}
            <div
              ref={drawingRef}
              className="relative h-[42svh] min-h-64 w-full lg:h-auto lg:flex-1"
            >
              <ControllerDrawing
                view="live"
                model={model}
                explode={explode}
                followMotion={followMotion}
                onAnchors={update}
              />
            </div>
            {labels("bottom", "z-10 hidden w-44 lg:flex")}
          </div>
          <div className="hidden flex-col justify-between gap-1 py-5 pr-4 lg:flex">
            {labels("right")}
          </div>
        </div>

        <div className="px-3 pb-3 lg:hidden">
          {last ? (
            <CalloutLabel
              id={last.id}
              side="bottom"
              position={last.position}
              className="mx-auto w-fit text-base"
              reading={m.bench_last_pressed()}
            >
              {buttonName(last.button, model)}
            </CalloutLabel>
          ) : (
            <p className="text-center text-base text-muted-foreground">
              {m.bench_press_any()}
            </p>
          )}
        </div>
        <CalloutLines api={callouts}>
          {parts.map((part) => (
            <PartLine key={part.id} part={part} className="hidden lg:inline" />
          ))}
          {last ? (
            <CalloutLine
              key={`last-${last.id}`}
              id={last.id}
              side="bottom"
              active
              className="lg:hidden"
            />
          ) : null}
        </CalloutLines>
      </div>
      <ul className="order-1 grid grid-cols-2 gap-px border-b border-rule bg-border sm:grid-cols-3 lg:hidden">
        {parts.map((part) => (
          <PartRow
            key={part.id}
            part={part}
            model={model}
            baseline={baseline[part.button]}
          />
        ))}
      </ul>
    </>
  );
};

/** Every button at a glance, for a controller without a drawing. */
export const PanelStage = ({
  info,
  baseline,
}: {
  info: ControllerInfo;
  baseline: Counts;
}) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-6 border-b border-rule paper-grid px-3 py-5 sm:px-6 sm:py-8">
    <div className="flex w-full max-w-4xl flex-col gap-1">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 type-plate text-xl wrap-anywhere sm:text-2xl">
        {shortName(info.name)}
        <SourceTag source={info.source} />
      </p>
      <p className="max-w-prose text-sm">{m.bench_no_drawing()}</p>
    </div>
    <ButtonPanel
      buttons={info.capabilities.buttons}
      renderKey={(button) => (
        <LivePanelKey
          key={button}
          button={button}
          model={info.model}
          baseline={baseline[button]}
        />
      )}
    />
  </div>
);
