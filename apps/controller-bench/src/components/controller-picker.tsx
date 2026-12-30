import { SIMULATED_MODELS } from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { cn } from "cn";
import type { CSSProperties } from "react";

import { ControllerStill } from "@/scene/controller-still";
import { sceneModel } from "@/scene/models";

/** Drawn this small, the lines need more ink. */
export const THUMB = {
  "--still-ink": "var(--foreground)",
  "--still-stroke": "15",
} as CSSProperties;
/** The outline alone, readable on the ink of a chosen option. */
const CHOSEN = {
  ...THUMB,
  "--still-body": "transparent",
  "--still-ink": "var(--primary-foreground)",
  "--still-part": "transparent",
  "--still-shade": "transparent",
} as CSSProperties;

const nameOf = (model: SimulatedModel) => sceneModel(model)?.name ?? model;

/** The five drawn controllers, each picked by its own outline. */
export const ControllerPicker = <Extra extends string = never>({
  name,
  legend,
  value,
  onPick,
  extra,
  labels = false,
  showLegend = false,
  className,
}: {
  /** Of the radio group: unique on the page. */
  name: string;
  legend: string;
  /** null while nothing was picked. */
  value: SimulatedModel | Extra | null;
  onPick: (model: SimulatedModel | Extra) => void;
  /** One more choice, without a drawing. */
  extra?: { id: Extra; label: string };
  /** Shows the names, where there is room for them. */
  labels?: boolean;
  showLegend?: boolean;
  className?: string;
}) => {
  const option =
    "relative flex min-h-11 min-w-0 cursor-pointer flex-col items-center justify-center gap-1 border-rule bg-card px-1 py-1 text-center text-sm leading-tight font-semibold not-last:border-r hover:bg-accent has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-ring";
  return (
    <fieldset className={cn("grid", className)}>
      <legend
        className={showLegend ? "mb-2 text-base font-semibold" : "sr-only"}
      >
        {legend}
      </legend>
      {SIMULATED_MODELS.map((model) => (
        <label key={model} title={nameOf(model)} className={option}>
          <input
            type="radio"
            name={name}
            value={model}
            checked={value === model}
            onChange={() => onPick(model)}
            className="sr-only"
          />
          <ControllerStill
            model={model}
            className={cn("w-full", labels ? "h-12 sm:h-16" : "h-9 lg:h-12")}
            style={value === model ? CHOSEN : THUMB}
          />
          <span className={cn(!labels && "sr-only")}>{nameOf(model)}</span>
        </label>
      ))}
      {extra ? (
        <label className={option}>
          <input
            type="radio"
            name={name}
            value={extra.id}
            checked={value === extra.id}
            onChange={() => onPick(extra.id)}
            className="sr-only"
          />
          {extra.label}
        </label>
      ) : null}
    </fieldset>
  );
};
