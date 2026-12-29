/** Measures where sticks rest after somebody lets go of them. Pure. */

import type { Vec2 } from "@lab/controller/contract";

import type { StickResult } from "@/diagnosis/contract";
import {
  MAX_FRAME_GAP_MS,
  REST_HAND_DEFLECTION,
  REST_MS,
} from "@/diagnosis/thresholds";

/** Everything released and no longer travelling for this long. */
const SETTLE_MS = 200;
const TRAVELLING = 0.02;
/** More travel than this while measuring means a hand came back. */
const TOUCHED = 0.12;
/**
 * A worn sensor may never hold still. After this long near the center, or after
 * this many restarts, the measurement goes on anyway and records the wavering.
 */
const SETTLE_LIMIT_MS = 1500;
const MAX_RESTARTS = 3;

/** Mean position and wavering, as in a report. */
export type RestReading = StickResult["rest"];

interface Extremes {
  sum: Vec2;
  min: Vec2;
  max: Vec2;
}

export interface RestMeasurement {
  phase: "waiting" | "settling" | "measuring" | "done";
  /** Which sticks have been pushed since the start. */
  pushed: readonly boolean[];
  /** When the current phase started, on the frame's clock. */
  since: number;
  /** When every stick came near the center. null while a hand holds one. */
  releasedSince: number | null;
  /** The previous frame, to notice when readings stop arriving. */
  last: number;
  /** Where the sticks were when the phase started. */
  anchor: readonly Vec2[];
  restarts: number;
  seen: readonly Extremes[];
  count: number;
  /** 0 to 1 while measuring. */
  progress: number;
  /** Set only when done. */
  rest: readonly RestReading[] | null;
}

const ORIGIN: Vec2 = { x: 0, y: 0 };

/** Measures `sticks` sticks at once. It starts when all of them have been moved. */
export const startRest = (sticks: number): RestMeasurement => ({
  anchor: Array.from({ length: sticks }, () => ORIGIN),
  count: 0,
  last: 0,
  phase: "waiting",
  progress: 0,
  pushed: Array.from({ length: sticks }, () => false),
  releasedSince: null,
  rest: null,
  restarts: 0,
  seen: [],
  since: 0,
});

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);
const isPushed = (stick: Vec2) =>
  distance(stick, ORIGIN) > REST_HAND_DEFLECTION;

const farthest = (sticks: readonly Vec2[], anchor: readonly Vec2[]) =>
  Math.max(...sticks.map((stick, index) => distance(stick, anchor[index])));

const settle = (
  state: RestMeasurement,
  sticks: readonly Vec2[],
  t: number
): RestMeasurement => ({
  ...state,
  anchor: sticks,
  last: t,
  phase: "settling",
  progress: 0,
  releasedSince: sticks.some(isPushed) ? null : t,
  rest: null,
  since: t,
});

const extend = (seen: Extremes | undefined, { x, y }: Vec2): Extremes =>
  seen
    ? {
        max: { x: Math.max(seen.max.x, x), y: Math.max(seen.max.y, y) },
        min: { x: Math.min(seen.min.x, x), y: Math.min(seen.min.y, y) },
        sum: { x: seen.sum.x + x, y: seen.sum.y + y },
      }
    : { max: { x, y }, min: { x, y }, sum: { x, y } };

const summarize = (
  { max, min, sum }: Extremes,
  count: number
): RestReading => ({
  noise: Math.max(max.x - min.x, max.y - min.y) / 2,
  x: sum.x / count,
  y: sum.y / count,
});

const wait = (
  state: RestMeasurement,
  sticks: readonly Vec2[],
  t: number
): RestMeasurement => {
  const before = state.phase === "done" ? startRest(sticks.length) : state;
  const pushed = sticks.map(
    (stick, index) => before.pushed[index] || isPushed(stick)
  );
  if (pushed.every(Boolean)) {
    return settle({ ...before, pushed }, sticks, t);
  }
  return pushed.some((now, index) => now !== before.pushed[index])
    ? { ...before, pushed }
    : state;
};

const followRelease = (
  state: RestMeasurement,
  sticks: readonly Vec2[],
  t: number
): RestMeasurement => {
  if (state.releasedSince === null || sticks.some(isPushed)) {
    return settle(state, sticks, t);
  }
  const travelling = farthest(sticks, state.anchor) > TRAVELLING;
  const settled = !travelling && t - state.since >= SETTLE_MS;
  if (settled || t - state.releasedSince >= SETTLE_LIMIT_MS) {
    return {
      ...state,
      anchor: sticks,
      count: 0,
      last: t,
      phase: "measuring",
      // Wavering so much that it never settled: restarting would not help.
      restarts: settled ? state.restarts : MAX_RESTARTS,
      seen: [],
      since: t,
    };
  }
  return travelling
    ? { ...state, anchor: sticks, last: t, since: t }
    : { ...state, last: t };
};

const measure = (
  state: RestMeasurement,
  sticks: readonly Vec2[],
  t: number
): RestMeasurement => {
  const touched =
    state.restarts < MAX_RESTARTS && farthest(sticks, state.anchor) > TOUCHED;
  if (touched || sticks.some(isPushed)) {
    return settle({ ...state, restarts: state.restarts + 1 }, sticks, t);
  }
  const seen = sticks.map((stick, index) => extend(state.seen[index], stick));
  const count = state.count + 1;
  const progress = Math.min(1, (t - state.since) / REST_MS);
  const next = { ...state, count, last: t, progress, seen };
  return progress < 1
    ? next
    : {
        ...next,
        phase: "done",
        rest: seen.map((extremes) => summarize(extremes, count)),
      };
};

/**
 * Nobody saw what the sticks did during a long gap, so it only counts as time up
 * to a limit. Starting over instead would never end on a very slow device.
 */
const withoutGap = (state: RestMeasurement, t: number): RestMeasurement => {
  const unseen = t - state.last - MAX_FRAME_GAP_MS;
  return unseen > 0
    ? {
        ...state,
        releasedSince:
          state.releasedSince === null ? null : state.releasedSince + unseen,
        since: state.since + unseen,
      }
    : state;
};

/** The next state after one reading. Returns the same object when nothing changed. */
export const measureRest = (
  state: RestMeasurement,
  sticks: readonly Vec2[],
  t: number
): RestMeasurement => {
  if (state.phase === "waiting" || state.phase === "done") {
    return wait(state, sticks, t);
  }
  if (t < state.last) {
    // Another clock: nothing measured so far can be compared with.
    return settle(state, sticks, t);
  }
  const now = withoutGap(state, t);
  return now.phase === "settling"
    ? followRelease(now, sticks, t)
    : measure(now, sticks, t);
};

/** Stops waiting for a push: a stick that does not respond cannot give one. */
export const skipPush = (
  state: RestMeasurement,
  sticks: readonly Vec2[],
  t: number
): RestMeasurement =>
  state.phase === "waiting" ? settle(state, sticks, t) : state;
