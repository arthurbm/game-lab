/**
 * What the engraving draws: a report turned into the state of each area. Pure,
 * so the same report always gives the same plate.
 */

import { BUTTONS } from "@lab/controller/contract";
import type {
  ButtonId,
  Capabilities,
  ControllerInfo,
  StickId,
  TriggerId,
} from "@lab/controller/contract";

import type { Report, Results, Step, Verdict } from "@/diagnosis/contract";
import { reachOf } from "@/diagnosis/results";
import { shortName } from "@/lib/format";
import { stepKey, stepVerdict } from "@/lib/parts";

import { findingsOf } from "./findings";
import type { PrintFinding } from "./findings";
import { clamp, designFor } from "./geometry";
import type { Design, RosetteInput, TravelInput } from "./geometry";
import { HOLES } from "./layout";

/**
 * "pending": the press has not reached it. "untested": skipped or unreadable,
 * hatched. "silent": tested, and nothing came. "drawn": there is a measurement.
 */
export type AreaState = "drawn" | "pending" | "silent" | "untested";

interface Area {
  state: AreaState;
  verdict: Verdict;
}

export interface ButtonArea extends Area {
  /** Holes from the first position on, and blanks from the last one back. */
  punched: number;
  missed: number;
  /** The contact bounced: the punch went in twice. */
  doubled: boolean;
  /** Pressed with nobody touching it. */
  stuck: boolean;
}

export type StickArea = Area & RosetteInput;
export type TriggerArea = Area & TravelInput;
export type TouchpadArea = Area & { coverage: number };

export interface Plate {
  controller: Pick<ControllerInfo, "model"> & { name: string };
  simulated: boolean;
  design: Design;
  buttons: Record<ButtonId, ButtonArea>;
  sticks: Record<StickId, StickArea>;
  triggers: Record<TriggerId, TriggerArea>;
  touchpad: TouchpadArea;
  /** What failed, worst first, in words. Empty while the press is running. */
  findings: readonly PrintFinding[];
}

export interface PlateInput extends Pick<Report, "controller" | "results"> {
  /** Steps still to come. None in a finished report. */
  pending?: readonly Step[];
  /** The requests of the button being perforated: answered or not. */
  marks?: { button: ButtonId; answers: readonly boolean[] };
}

const canRead = (step: Step, capabilities: Capabilities): boolean => {
  switch (step.kind) {
    case "rest": {
      return true;
    }
    case "button": {
      return capabilities.buttons.includes(step.button);
    }
    case "trigger": {
      return capabilities.analogTriggers;
    }
    case "stick": {
      return capabilities.sticks?.includes(step.stick) ?? true;
    }
    case "touchpad": {
      return capabilities.touchpad;
    }
    default: {
      return step satisfies never;
    }
  }
};

const MAX_NAME = 34;

const printedName = (name: string) => {
  const short = shortName(name).trim();
  return short.length > MAX_NAME ? `${short.slice(0, MAX_NAME - 1)}…` : short;
};

/** What tells one controller from another, as far as a report knows. */
const identityOf = ({
  model,
  name,
  hardwareVersion,
  firmwareVersion,
}: ControllerInfo) =>
  [model, shortName(name), hardwareVersion, firmwareVersion].join("|");

const punches = (
  results: Results,
  button: ButtonId,
  answers: readonly boolean[] | null
) => {
  const result = results.buttons[button];
  const answered = answers
    ? answers.filter(Boolean).length
    : clamp(Math.round(result.answered), 0, HOLES);
  const asked = answers
    ? answers.length
    : clamp(Math.round(result.asked), 0, HOLES);
  return { missed: Math.max(0, asked - answered), punched: answered };
};

export const plateOf = ({
  controller,
  results,
  pending = [],
  marks,
}: PlateInput): Plate => {
  const waiting = new Set(pending.map(stepKey));
  const area = (step: Step): Area => {
    const verdict = stepVerdict(step, results);
    if (!canRead(step, controller.capabilities)) {
      return { state: "untested", verdict: "untested" };
    }
    if (waiting.has(stepKey(step))) {
      return { state: "pending", verdict: "untested" };
    }
    if (verdict === "untested") {
      return { state: "untested", verdict };
    }
    return { state: verdict === "no-response" ? "silent" : "drawn", verdict };
  };

  const stick = (id: StickId): StickArea => ({
    ...area({ kind: "stick", stick: id }),
    reach: reachOf(results.sticks[id]),
    rest: results.sticks[id].rest,
  });
  const trigger = (id: TriggerId): TriggerArea => ({
    ...area({ kind: "trigger", trigger: id }),
    max: results.triggers[id].max,
    rest: results.triggers[id].rest,
  });

  return {
    buttons: Object.fromEntries(
      BUTTONS.map((button): [ButtonId, ButtonArea] => {
        const answers = marks?.button === button ? marks.answers : null;
        return [
          button,
          {
            ...area({ button, kind: "button" }),
            ...punches(results, button, answers),
            doubled: results.buttons[button].bounces > 0,
            stuck: results.buttons[button].stuck,
          },
        ];
      })
    ) as Record<ButtonId, ButtonArea>,
    controller: {
      model: controller.model,
      name: printedName(controller.name),
    },
    design: designFor(identityOf(controller)),
    findings: pending.length > 0 ? [] : findingsOf({ controller, results }),
    simulated: controller.source === "simulator",
    sticks: { left: stick("left"), right: stick("right") },
    touchpad: {
      ...area({ kind: "touchpad" }),
      coverage: clamp(results.touchpad.coverage),
    },
    triggers: { l2: trigger("l2"), r2: trigger("r2") },
  };
};
