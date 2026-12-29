/**
 * The signal stability check: about ten seconds of a turning stick, and how
 * evenly its readings reached this page. Pure.
 */

import type { ControllerFrame, Vec2 } from "@lab/controller/contract";
import { analyzeSignal } from "@lab/controller/signal";
import type { SignalStability } from "@lab/controller/signal";

export const SIGNAL_MS = 10_000;
/** The visitor may stop turning, or nothing may arrive: it ends anyway. */
const SIGNAL_LIMIT_MS = 30_000;
/** A stick this far out is being turned. */
const TURNING_RADIUS = 0.5;

/**
 * Some sources send nothing while nothing on the controller moves. A silence
 * this long, after which the stick is still in the same place, is a hand that
 * stopped. When the stick is somewhere else, readings were lost on the way.
 */
const PAUSE_MS = 60;
const SAME_PLACE = 0.1;
/** What a pause is replaced with, at most. */
const USUAL_INTERVAL_MS = 16;

/** Below these there is nothing to judge. */
const MIN_RECORDED_MS = 5000;
const MIN_READINGS = 100;

/** Browsers themselves are late by this much now and then. */
const TOLERATED_GAPS = 3;
const TOLERATED_GAP_MS = 50;
/** Long enough to feel in a game as a moment without control. */
export const DROP_MS = 150;

export type SignalFinding = "drops" | "even" | "not-enough" | "short-gaps";

export interface SignalResult {
  finding: SignalFinding;
  /** null when there was too little to measure. */
  stability: SignalStability | null;
}

export interface SignalCheck {
  phase: "waiting" | "recording" | "done";
  since: number;
  /** When each reading arrived, with the hand's pauses taken out. */
  arrivals: readonly number[];
  /** The last reading on its own clock, and how much was taken out so far. */
  lastArrival: number | null;
  removed: number;
  sticks: ControllerFrame["sticks"] | null;
  /** Set only when done. */
  result: SignalResult | null;
}

export const startSignal = (): SignalCheck => ({
  arrivals: [],
  lastArrival: null,
  phase: "waiting",
  removed: 0,
  result: null,
  since: 0,
  sticks: null,
});

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

const recorded = (arrivals: readonly number[]) =>
  arrivals.length > 0 ? (arrivals.at(-1) ?? 0) - arrivals[0] : 0;

export const judgeSignal = (arrivals: readonly number[]): SignalResult => {
  const stability = analyzeSignal(arrivals, { windowMs: SIGNAL_LIMIT_MS });
  if (
    !stability ||
    stability.readings < MIN_READINGS ||
    recorded(arrivals) < MIN_RECORDED_MS
  ) {
    return { finding: "not-enough", stability };
  }
  const { gaps, longestGapMs } = stability;
  if (gaps > 0 && longestGapMs >= DROP_MS) {
    return { finding: "drops", stability };
  }
  const even = gaps <= TOLERATED_GAPS && longestGapMs <= TOLERATED_GAP_MS;
  return { finding: gaps === 0 || even ? "even" : "short-gaps", stability };
};

const record = (
  check: SignalCheck,
  { samples, sticks }: Pick<ControllerFrame, "samples" | "sticks">
): SignalCheck => {
  if (samples.length === 0) {
    return check;
  }
  const travel = check.sticks
    ? Math.max(
        distance(sticks.left, check.sticks.left),
        distance(sticks.right, check.sticks.right)
      )
    : 0;
  const added: number[] = [];
  let { lastArrival, removed } = check;
  for (const sample of samples) {
    if (lastArrival !== null && sample <= lastArrival) {
      continue;
    }
    const silence = lastArrival === null ? 0 : sample - lastArrival;
    if (silence > PAUSE_MS && travel < SAME_PLACE) {
      removed += silence - USUAL_INTERVAL_MS;
    }
    lastArrival = sample;
    added.push(sample - removed);
  }
  return {
    ...check,
    arrivals: [...check.arrivals, ...added],
    lastArrival,
    removed,
    sticks,
  };
};

/** The next state after one frame. Returns the same object when nothing changed. */
export const advanceSignal = (
  check: SignalCheck,
  frame: Pick<ControllerFrame, "samples" | "sticks" | "t">
): SignalCheck => {
  if (check.phase === "done") {
    return check;
  }
  if (check.phase === "waiting") {
    const { left, right } = frame.sticks;
    const turning = [left, right].some(
      ({ x, y }) => Math.hypot(x, y) >= TURNING_RADIUS
    );
    // This frame's samples are from before the turn.
    return turning
      ? { ...check, phase: "recording", since: frame.t, sticks: frame.sticks }
      : check;
  }
  const next = record(check, frame);
  const ended =
    recorded(next.arrivals) >= SIGNAL_MS ||
    frame.t - next.since >= SIGNAL_LIMIT_MS;
  return ended
    ? { ...next, phase: "done", result: judgeSignal(next.arrivals) }
    : next;
};

/** 0 to 1. */
export const signalProgress = ({ arrivals }: SignalCheck) =>
  Math.min(1, recorded(arrivals) / SIGNAL_MS);

/**
 * The longest interval in each slice of the measurement, in ms. A gap fills every
 * slice it covers. 0 where nothing was recorded yet.
 */
export const stripColumns = (
  arrivals: readonly number[],
  columns: number
): number[] => {
  const strip = Array.from({ length: columns }, () => 0);
  const [start] = arrivals;
  const columnAt = (t: number) =>
    Math.min(columns - 1, Math.floor(((t - start) / SIGNAL_MS) * columns));
  for (let index = 1; index < arrivals.length; index += 1) {
    const interval = arrivals[index] - arrivals[index - 1];
    const last = columnAt(arrivals[index]);
    for (let at = columnAt(arrivals[index - 1]); at <= last; at += 1) {
      strip[at] = Math.max(strip[at], interval);
    }
  }
  return strip;
};
