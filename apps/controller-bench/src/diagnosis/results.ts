import { BUTTONS } from "@lab/controller/contract";
import type { ButtonId } from "@lab/controller/contract";

import type {
  ButtonResult,
  Results,
  StickResult,
  TriggerResult,
  Verdict,
} from "./contract";
import {
  ASKS_PER_BUTTON,
  MOVEMENT_MIN,
  STICK_CENTER_MAX,
  STICK_NOISE_MAX,
  STICK_RANGE_MIN,
  TOUCHPAD_COVERAGE_MIN,
  TRIGGER_FULL_MIN,
  TRIGGER_REST_MAX,
} from "./thresholds";

const emptyButton = (): ButtonResult => ({
  verdict: "untested",
  asked: 0,
  answered: 0,
  bounces: 0,
  stuck: false,
});

export const emptyRange = (): StickResult["range"] => ({
  minX: 0,
  maxX: 0,
  minY: 0,
  maxY: 0,
});

const emptyStick = (): StickResult => ({
  verdict: "untested",
  rest: { x: 0, y: 0, noise: 0 },
  range: emptyRange(),
});

const emptyTrigger = (): TriggerResult => ({
  verdict: "untested",
  rest: 0,
  max: 0,
});

export const emptyResults = (): Results => ({
  buttons: Object.fromEntries(
    BUTTONS.map((button) => [button, emptyButton()])
  ) as Record<ButtonId, ButtonResult>,
  triggers: { l2: emptyTrigger(), r2: emptyTrigger() },
  sticks: { left: emptyStick(), right: emptyStick() },
  touchpad: { verdict: "untested", coverage: 0 },
});

export const judgeButton = (result: Omit<ButtonResult, "verdict">): Verdict => {
  if (result.answered === 0) {
    return "no-response";
  }
  const clean =
    result.answered === ASKS_PER_BUTTON &&
    result.bounces === 0 &&
    !result.stuck;
  return clean ? "approved" : "intermittent";
};

export const judgeTrigger = ({
  rest,
  max,
}: Omit<TriggerResult, "verdict">): Verdict => {
  if (rest > TRIGGER_REST_MAX) {
    return "out-of-spec";
  }
  if (max - rest < MOVEMENT_MIN) {
    return "no-response";
  }
  return max >= TRIGGER_FULL_MIN ? "approved" : "out-of-spec";
};

/** Distance from the center at rest, from 0 to 1. */
export const centerOffset = ({ rest }: Pick<StickResult, "rest">) =>
  Math.hypot(rest.x, rest.y);

export const isOffCenter = (stick: Pick<StickResult, "rest">) =>
  centerOffset(stick) > STICK_CENTER_MAX;

export const isNoisy = ({ rest }: Pick<StickResult, "rest">) =>
  rest.noise > STICK_NOISE_MAX;

export const DIRECTIONS = ["left", "right", "up", "down"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** How far the stick went in each direction, from 0 to 1. */
export const reachOf = ({
  range,
}: Pick<StickResult, "range">): Record<Direction, number> => ({
  down: Math.max(0, range.maxY),
  left: Math.max(0, -range.minX),
  right: Math.max(0, range.maxX),
  up: Math.max(0, -range.minY),
});

/** Directions in which the stick did not get close to the edge. */
export const shortDirections = (
  stick: Pick<StickResult, "range">
): Direction[] => {
  const reach = reachOf(stick);
  return DIRECTIONS.filter((direction) => reach[direction] < STICK_RANGE_MIN);
};

export const judgeStick = (
  result: Omit<StickResult, "verdict">,
  fullCircle: boolean
): Verdict => {
  const { minX, maxX, minY, maxY } = result.range;
  if (Math.max(maxX - minX, maxY - minY) < MOVEMENT_MIN) {
    return "no-response";
  }
  const good =
    fullCircle &&
    !isOffCenter(result) &&
    !isNoisy(result) &&
    shortDirections(result).length === 0;
  return good ? "approved" : "out-of-spec";
};

export const judgeTouchpad = (coverage: number): Verdict => {
  if (coverage === 0) {
    return "no-response";
  }
  return coverage >= TOUCHPAD_COVERAGE_MIN ? "approved" : "out-of-spec";
};
