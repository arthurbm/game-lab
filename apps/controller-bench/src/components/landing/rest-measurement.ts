/** Measures where a stick rests after somebody lets go of it. Pure. */

import type { Vec2 } from "@lab/controller/contract";

import { REST_MS } from "@/diagnosis/thresholds";

/** A push this far counts as moving the stick on purpose. */
const PUSHED = 0.5;
/** Released: near the center and no longer travelling. */
const RELEASED = 0.4;
const SETTLE_MS = 200;
/** More travel than this while measuring means a hand came back. */
const TOUCHED = 0.12;

export interface RestMeasurement {
  phase: "waiting" | "settling" | "measuring" | "done";
  /** When the current phase started, on the frame's clock. */
  since: number;
  /** Where the stick was when the phase started. */
  anchor: Vec2;
  sum: Vec2;
  count: number;
  /** 0 to 1 while measuring. */
  progress: number;
  /** Mean rest position. Set only when done. */
  rest: Vec2 | null;
}

const ORIGIN: Vec2 = { x: 0, y: 0 };

export const START: RestMeasurement = {
  anchor: ORIGIN,
  count: 0,
  phase: "waiting",
  progress: 0,
  rest: null,
  since: 0,
  sum: ORIGIN,
};

const distance = (a: Vec2, b: Vec2) => Math.hypot(a.x - b.x, a.y - b.y);

/** The next state after one reading. Returns the same object when nothing changed. */
export const measureRest = (
  state: RestMeasurement,
  stick: Vec2,
  t: number
): RestMeasurement => {
  const pushed = distance(stick, ORIGIN);
  if (state.phase === "waiting" || state.phase === "done") {
    return pushed > PUSHED
      ? { ...START, anchor: stick, phase: "settling", since: t }
      : state;
  }
  if (state.phase === "settling") {
    const travelling = distance(stick, state.anchor) > 0.02;
    if (travelling || pushed > RELEASED) {
      return { ...state, anchor: stick, since: t };
    }
    return t - state.since < SETTLE_MS
      ? state
      : { ...START, anchor: stick, phase: "measuring", since: t };
  }
  if (distance(stick, state.anchor) > TOUCHED) {
    return { ...START, anchor: stick, phase: "settling", since: t };
  }
  const sum = { x: state.sum.x + stick.x, y: state.sum.y + stick.y };
  const count = state.count + 1;
  const progress = Math.min(1, (t - state.since) / REST_MS);
  return progress < 1
    ? { ...state, count, progress, sum }
    : {
        ...state,
        count,
        phase: "done",
        progress: 1,
        rest: { x: sum.x / count, y: sum.y / count },
        sum,
      };
};
