/** The five jobs of the press. Each one is one kind of step of the guided test. */

import type { ControllerInfo } from "@lab/controller/contract";

import type { Session, Step } from "@/diagnosis/contract";
import { stepsFor } from "@/diagnosis/steps";
import { m } from "@/paraglide/messages.js";

export interface Operation {
  effect: () => string;
  kind: Step["kind"];
  /** Where `effect` speaks to the player, the same said of a simulation. */
  simulatedEffect?: () => string;
  title: () => string;
}

export const OPERATIONS: readonly Operation[] = [
  {
    effect: m.press_align_effect,
    kind: "rest",
    simulatedEffect: m.press_sim_align_effect,
    title: m.press_align_title,
  },
  {
    effect: m.press_perforate_effect,
    kind: "button",
    title: m.press_perforate_title,
  },
  {
    effect: m.press_pressure_effect,
    kind: "trigger",
    title: m.press_pressure_title,
  },
  {
    effect: m.press_rosette_effect,
    kind: "stick",
    simulatedEffect: m.press_sim_rosette_effect,
    title: m.press_rosette_title,
  },
  {
    effect: m.press_ink_effect,
    kind: "touchpad",
    title: m.press_ink_title,
  },
];

export const operationOf = (step: Step): Operation =>
  OPERATIONS.find(({ kind }) => kind === step.kind) ?? OPERATIONS[0];

export type OperationStatus =
  | "current"
  | "done"
  | "pending"
  /** Not in this session: a redo asks only for what was not approved. */
  | "kept"
  /** The reading does not reach it, so it is never asked for. */
  | "unreadable";

export const operationStatus = (
  { kind }: Operation,
  { index, steps }: Pick<Session, "index" | "steps">,
  capabilities: ControllerInfo["capabilities"]
): OperationStatus => {
  if (!stepsFor(capabilities).some((step) => step.kind === kind)) {
    return "unreadable";
  }
  if (steps.at(index)?.kind === kind) {
    return "current";
  }
  const isIts = (step: Step) => step.kind === kind;
  if (!steps.some(isIts)) {
    return "kept";
  }
  return steps.slice(index).some(isIts) ? "pending" : "done";
};
