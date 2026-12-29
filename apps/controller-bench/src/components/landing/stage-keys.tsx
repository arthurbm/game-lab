import type { StickId } from "@lab/controller/contract";
import type { ManualSource } from "@lab/controller/sources/manual";
import { simulatedInfo } from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { cn } from "cn";
import { useEffect, useId, useRef, useState } from "react";

import { PARTS, buttonName, stepName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

const KEY =
  "min-h-8 border border-rule bg-background px-2 text-sm active:bg-signal active:text-signal-foreground focus-visible:outline-3 focus-visible:outline-ring";

const ARROWS: Partial<Record<string, readonly [number, number]>> = {
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
};

const isPress = (key: string) => key === " " || key === "Enter";

const StickKey = ({
  manual,
  stick,
}: {
  manual: ManualSource;
  stick: StickId;
}) => {
  const release = () => manual.moveStick(stick, 0, 0);
  return (
    <button
      type="button"
      className={KEY}
      onBlur={release}
      onKeyDown={(event) => {
        const to = ARROWS[event.key];
        if (to) {
          event.preventDefault();
          manual.moveStick(stick, to[0], to[1]);
        }
      }}
      onKeyUp={release}
    >
      {stepName({ kind: "stick", stick })}
    </button>
  );
};

/**
 * The drawing answers only to a pointer. This is the same controller for the
 * keyboard: one stop on the way, which opens the keys for whoever wants them.
 */
export const StageKeys = ({
  manual,
  model,
  compact,
}: {
  manual: ManualSource;
  model: SimulatedModel;
  /** The drawing is small: the keys go below it. */
  compact: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        toggle.current?.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [open]);
  return (
    <div
      className={cn(
        "absolute inset-x-0 z-10 flex flex-col",
        compact ? "top-full" : "bottom-0"
      )}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          KEY,
          "min-h-10 self-start font-semibold",
          !open && "not-focus-visible:sr-only"
        )}
      >
        {open ? m.landing_stage_keys_close() : m.landing_stage_keys()}
      </button>
      {open ? (
        <fieldset
          id={panel}
          className="flex max-h-[40svh] min-w-0 flex-wrap gap-1.5 overflow-y-auto border-y-2 border-rule bg-card p-3"
        >
          <legend className="sr-only">{m.landing_stage_keys()}</legend>
          <p className="w-full text-sm">{m.landing_stage_keys_hint()}</p>
          {PARTS.filter(({ button }) =>
            simulatedInfo(model).capabilities.buttons.includes(button)
          ).map(({ button }) => (
            <button
              key={button}
              type="button"
              className={KEY}
              onBlur={() => manual.press(button, false)}
              onKeyDown={(event) => {
                if (isPress(event.key) && !event.repeat) {
                  manual.press(button, true);
                }
              }}
              onKeyUp={(event) => {
                if (isPress(event.key)) {
                  manual.press(button, false);
                }
              }}
            >
              {buttonName(button, model)}
            </button>
          ))}
          <StickKey manual={manual} stick="left" />
          <StickKey manual={manual} stick="right" />
        </fieldset>
      ) : null}
    </div>
  );
};
