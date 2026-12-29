import type { ButtonId, ControllerModel } from "@lab/controller/contract";
import { cn } from "cn";

import { ButtonGlyph, hasGlyph } from "@/components/button-glyph";
import { usePressed, usePresses } from "@/hooks/use-button-state";
import { buttonName } from "@/lib/parts";

/** Where each button sits in its 3 by 3 cross. */
const CROSS: Partial<Record<ButtonId, string>> = {
  circle: "col-start-3 row-start-2",
  cross: "col-start-2 row-start-3",
  dpadDown: "col-start-2 row-start-3",
  dpadLeft: "col-start-1 row-start-2",
  dpadRight: "col-start-3 row-start-2",
  dpadUp: "col-start-2 row-start-1",
  square: "col-start-1 row-start-2",
  triangle: "col-start-2 row-start-1",
};

const FACE = ["triangle", "square", "circle", "cross"] as const;
const DPAD = ["dpadUp", "dpadLeft", "dpadRight", "dpadDown"] as const;

/** Longer names do not fit a cross key. Its place in the cross names it. */
const MAX_KEY_LETTERS = 2;

const KeyFace = ({
  button,
  model,
}: {
  button: ButtonId;
  model: ControllerModel;
}) => {
  const name = buttonName(button, model);
  if (!hasGlyph(button, model) && name.length <= MAX_KEY_LETTERS) {
    return <span className="type-plate text-xl sm:text-2xl">{name}</span>;
  }
  return (
    <>
      <span className="sr-only">{name}</span>
      <ButtonGlyph
        button={button}
        model={model}
        className="size-5 stroke-3 sm:size-6"
      />
    </>
  );
};

/** One button on the panel. `reading` is its count, or its verdict. */
export const PanelKey = ({
  button,
  model,
  active,
  reading,
}: {
  button: ButtonId;
  model: ControllerModel;
  active: boolean;
  reading?: React.ReactNode;
}) => {
  const place = CROSS[button];
  const frame =
    "border-rule bg-background data-active:bg-signal data-active:text-signal-foreground";
  if (place) {
    return (
      <div
        data-active={active || undefined}
        className={cn(
          "flex size-13 flex-col items-center justify-center gap-0.5 border-2 leading-none sm:size-18",
          !button.startsWith("dpad") && "rounded-full",
          frame,
          place
        )}
      >
        <KeyFace button={button} model={model} />
        <span className="type-reading text-xs">{reading}</span>
      </div>
    );
  }
  return (
    <div
      data-active={active || undefined}
      className={cn(
        "flex min-h-10 min-w-0 items-center justify-between gap-2 border-2 px-2.5 py-1 text-sm leading-tight font-semibold",
        frame
      )}
    >
      {buttonName(button, model)}
      <span className="type-reading text-xs">{reading}</span>
    </div>
  );
};

export const LivePanelKey = ({
  button,
  model,
  baseline,
}: {
  button: ButtonId;
  model: ControllerModel;
  baseline: number;
}) => {
  const active = usePressed(button);
  const presses = usePresses(button, baseline);
  return (
    <PanelKey
      button={button}
      model={model}
      active={active}
      reading={`×${presses}`}
    />
  );
};

/**
 * The buttons of a controller that has no drawing, grouped by where they sit.
 * Only those in `buttons` appear.
 */
export const ButtonPanel = ({
  buttons,
  renderKey,
  className,
}: {
  buttons: readonly ButtonId[];
  renderKey: (button: ButtonId) => React.ReactNode;
  className?: string;
}) => {
  const keys = (ids: readonly ButtonId[]) =>
    ids.filter((id) => buttons.includes(id)).map(renderKey);
  const cross = "grid grid-cols-3 grid-rows-3 gap-1 self-center";
  const side = "flex min-w-0 flex-col justify-between gap-4";
  return (
    <div className={cn("@container w-full", className)}>
      <div className="mx-auto grid max-w-4xl grid-cols-2 gap-x-3 gap-y-5 @2xl:grid-cols-[minmax(0,1fr)_minmax(9rem,13rem)_minmax(0,1fr)] @2xl:gap-x-8">
        <div className={side}>
          <div className="grid gap-1">{keys(["l2", "l1"])}</div>
          <div className={cross}>{keys(DPAD)}</div>
          {keys(["l3"])}
        </div>
        <div className="flex flex-col justify-center gap-1 @max-2xl:order-last @max-2xl:col-span-2">
          {keys(["touchpad", "share", "ps", "options"])}
        </div>
        <div className={side}>
          <div className="grid gap-1">{keys(["r2", "r1"])}</div>
          <div className={cross}>{keys(FACE)}</div>
          {keys(["r3"])}
        </div>
      </div>
    </div>
  );
};
