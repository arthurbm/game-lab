/** Each fault in a few words, for a print that travels without its page. */

import type { Report, Results, Step } from "@/diagnosis/contract";
import { formatPercent } from "@/diagnosis/format";
import {
  DIRECTIONS,
  centerOffset,
  isNoisy,
  isOffCenter,
  reachOf,
} from "@/diagnosis/results";
import type { Direction } from "@/diagnosis/results";
import { isFault, readableSteps } from "@/diagnosis/steps";
import { STICK_RANGE_MIN, TRIGGER_REST_MAX } from "@/diagnosis/thresholds";
import { stepName, stepVerdict } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import type { Reach } from "./geometry";

export interface PrintFinding {
  step: Step;
  /** From 1. The same in the callout, the footer and the legend. */
  number: number;
  name: string;
  /** Only the main one. The report has the rest. */
  reason: string;
}

const DIRECTION_NAMES: Record<Direction, () => string> = {
  down: m.diagnosis_direction_down,
  left: m.diagnosis_direction_left,
  right: m.diagnosis_direction_right,
  up: m.diagnosis_direction_up,
};

/** The direction in which the stick fell the shortest. null when none did. */
export const shortestSide = (reach: Reach): Direction | null => {
  let shortest: Direction | null = null;
  for (const side of DIRECTIONS) {
    if (
      reach[side] < STICK_RANGE_MIN &&
      (shortest === null || reach[side] < reach[shortest])
    ) {
      shortest = side;
    }
  }
  return shortest;
};

const stickReason = (stick: Results["sticks"]["left"]): string => {
  if (stick.verdict === "no-response") {
    return m.press_find_no_movement();
  }
  if (isOffCenter(stick)) {
    return m.press_find_off_center({
      percent: formatPercent(centerOffset(stick)),
    });
  }
  const reach = reachOf(stick);
  const side = shortestSide(reach);
  if (side) {
    return m.press_find_short({
      direction: DIRECTION_NAMES[side](),
      percent: formatPercent(reach[side]),
    });
  }
  return isNoisy(stick)
    ? m.press_find_noisy({ percent: formatPercent(stick.rest.noise) })
    : m.press_find_no_circle();
};

const triggerReason = ({
  max,
  rest,
  verdict,
}: Results["triggers"]["l2"]): string => {
  if (verdict === "no-response") {
    return m.press_find_no_movement();
  }
  return rest > TRIGGER_REST_MAX
    ? m.press_find_trigger_rest({ percent: formatPercent(rest) })
    : m.press_find_trigger_short({ percent: formatPercent(max) });
};

const buttonReason = ({
  answered,
  asked,
  bounces,
  stuck,
  verdict,
}: Results["buttons"]["cross"]): string => {
  if (verdict === "no-response") {
    return m.press_find_no_response();
  }
  if (stuck) {
    return m.press_find_stuck();
  }
  return bounces > 0
    ? m.reports_measure_bounces({ count: bounces })
    : m.press_find_partial({ answered, asked });
};

const reasonFor = (step: Step, results: Results): string => {
  switch (step.kind) {
    case "rest": {
      return m.press_find_stuck();
    }
    case "button": {
      return buttonReason(results.buttons[step.button]);
    }
    case "trigger": {
      return triggerReason(results.triggers[step.trigger]);
    }
    case "stick": {
      return stickReason(results.sticks[step.stick]);
    }
    case "touchpad": {
      const { coverage, verdict } = results.touchpad;
      return verdict === "no-response"
        ? m.press_find_no_touch()
        : m.press_find_touchpad({ percent: formatPercent(coverage) });
    }
    default: {
      return step satisfies never;
    }
  }
};

const WORST_FIRST = ["no-response", "out-of-spec", "intermittent"] as const;

export const findingsOf = ({
  controller,
  results,
}: Pick<Report, "controller" | "results">): PrintFinding[] => {
  const failed = readableSteps(controller).filter((step) =>
    isFault(stepVerdict(step, results))
  );
  return WORST_FIRST.flatMap((verdict) =>
    failed.filter((step) => stepVerdict(step, results) === verdict)
  ).map((step, i) => ({
    name: stepName(step, controller.model),
    number: i + 1,
    reason: reasonFor(step, results),
    step,
  }));
};
