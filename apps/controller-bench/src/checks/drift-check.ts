/**
 * The drift check: let go of the sticks, three seconds of rest, one turn around
 * the edge. Pure: `frame.t` is its only clock.
 */

import type { ControllerFrame, StickId } from "@lab/controller/contract";

import type { StickResult, Verdict } from "@/diagnosis/contract";
import { isNoisy, isOffCenter, judgeStick } from "@/diagnosis/results";
import { STICK_LIMIT_MS } from "@/diagnosis/thresholds";

import { edgeProgress, followTurn, isFullTurn, startTurn } from "./edge-turn";
import type { EdgeTurn } from "./edge-turn";
import { measureRest, skipPush, startRest } from "./rest-measurement";
import type { RestMeasurement, RestReading } from "./rest-measurement";

export interface StickDrift extends StickResult {
  stick: StickId;
  /** false: the visitor did not finish the turn, so the range says nothing. */
  turned: boolean;
  moved: boolean;
  outline: readonly number[];
}

export interface DriftCheck {
  phase: "rest" | "edge" | "done";
  sticks: readonly StickId[];
  rest: RestMeasurement;
  turns: readonly EdgeTurn[];
  /** When a stick first moved in the "edge" phase. */
  turningSince: number | null;
  /** Set only when done. */
  results: readonly StickDrift[] | null;
}

type Sticks = Pick<ControllerFrame, "sticks" | "t">;

export const startDrift = (sticks: readonly StickId[]): DriftCheck => ({
  phase: "rest",
  rest: startRest(sticks.length),
  results: null,
  sticks,
  turningSince: null,
  turns: sticks.map(startTurn),
});

const positions = ({ sticks }: DriftCheck, frame: Sticks) =>
  sticks.map((stick) => frame.sticks[stick]);

/** The range only counts after a whole turn: half a turn is not a short stick. */
export const judgeDrift = (
  result: Pick<StickResult, "range" | "rest">,
  turned: boolean
): Verdict => {
  if (turned) {
    return judgeStick(result, true);
  }
  return isOffCenter(result) || isNoisy(result) ? "out-of-spec" : "untested";
};

const stickResult = (
  stick: StickId,
  rest: RestReading,
  turn: EdgeTurn
): StickDrift => {
  const { moved, outline, range } = turn;
  const turned = isFullTurn(turn);
  return {
    moved,
    outline,
    range,
    rest,
    stick,
    turned,
    verdict: judgeDrift({ range, rest }, turned),
  };
};

/** Ends the turn where it is. Does nothing before the rest is measured. */
export const finishTurn = (check: DriftCheck): DriftCheck => {
  const { rest } = check.rest;
  if (check.phase !== "edge" || !rest) {
    return check;
  }
  return {
    ...check,
    phase: "done",
    results: check.sticks.map((stick, index) =>
      stickResult(stick, rest[index], check.turns[index])
    ),
  };
};

/** The next state after one frame. Returns the same object when nothing changed. */
export const advanceDrift = (check: DriftCheck, frame: Sticks): DriftCheck => {
  if (check.phase === "done") {
    return check;
  }
  if (check.phase === "rest") {
    const rest = measureRest(check.rest, positions(check, frame), frame.t);
    if (rest === check.rest) {
      return check;
    }
    return { ...check, phase: rest.phase === "done" ? "edge" : "rest", rest };
  }
  const turns = positions(check, frame).map((position, index) =>
    followTurn(check.turns[index], position)
  );
  const moving = turns.some(({ moved }) => moved);
  const turningSince = check.turningSince ?? (moving ? frame.t : null);
  const next = { ...check, turningSince, turns };
  const complete = turns.every((turn) => edgeProgress(turn) === 1);
  const expired =
    turningSince !== null && frame.t - turningSince >= STICK_LIMIT_MS;
  return complete || expired ? finishTurn(next) : next;
};

/** Measures the rest without waiting for a push. */
export const measureNow = (check: DriftCheck, frame: Sticks): DriftCheck => ({
  ...check,
  rest: skipPush(check.rest, positions(check, frame), frame.t),
});

/** 0 to 1 within the current phase. */
export const driftProgress = ({ phase, rest, turns }: DriftCheck): number => {
  if (phase === "rest") {
    return rest.progress;
  }
  return phase === "done" ? 1 : Math.min(...turns.map(edgeProgress));
};
