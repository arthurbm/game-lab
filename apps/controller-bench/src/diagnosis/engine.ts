/**
 * The guided test engine. Pure: takes frames, returns a new session.
 *
 * Time comes only from `frame.t`. Every state has a deadline, so a dead input
 * never holds the test up.
 */

import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type {
  ButtonId,
  ControllerFrame,
  StickId,
  TriggerId,
  Vec2,
} from "@lab/controller/contract";

import type {
  DiagnosisEngine,
  Results,
  Session,
  Step,
  StickResult,
} from "./contract";
import { buildReport } from "./report";
import {
  emptyRange,
  emptyResults,
  judgeButton,
  judgeStick,
  judgeTouchpad,
  judgeTrigger,
} from "./results";
import { stepsFor } from "./steps";
import {
  ASKS_PER_BUTTON,
  ASK_MS,
  BOUNCE_MS,
  MAX_FRAME_GAP_MS,
  MOVEMENT_MIN,
  RELEASE_LIMIT_MS,
  RELEASE_SETTLE_MS,
  REST_HAND_DEFLECTION,
  REST_LIMIT_MS,
  REST_MS,
  START_LIMIT_MS,
  STICK_EDGE_RADIUS,
  STICK_LAPS,
  STICK_LIMIT_MS,
  STICK_SECTORS,
  TOUCHPAD_COLUMNS,
  TOUCHPAD_COVERAGE_MIN,
  TOUCHPAD_LIMIT_MS,
  TOUCHPAD_ROWS,
  TRIGGER_FULL_MIN,
  TRIGGER_LIMIT_MS,
  TRIGGER_REST_MAX,
} from "./thresholds";

const STICKS: StickId[] = ["left", "right"];
const TRIGGERS: TriggerId[] = ["l2", "r2"];

/**
 * Analog L2 and R2 have no contact of their own: the controller derives "pressed"
 * from the travel. A slow release flickers at the threshold, and that is not a
 * bounce. Digital triggers are plain buttons and are counted like any other.
 */
const ANALOG_BUTTONS: ReadonlySet<ButtonId> = new Set(TRIGGERS);

/** Time-weighted mean, with the extremes seen. */
interface AxisStats {
  sum: number;
  min: number;
  max: number;
}

type StepState =
  | {
      kind: "rest";
      /** Total time in the step, and in the current measurement, which can restart. */
      total: number;
      measured: number;
      down: ButtonId[];
      sticks: Record<StickId, { x: AxisStats; y: AxisStats }>;
      triggers: Record<TriggerId, AxisStats>;
    }
  | {
      kind: "button";
      phase: "release" | "ask";
      /** Time in the current phase and, in "release", since everything was let go. */
      elapsed: number;
      quiet: number;
      index: number;
      answered: number;
      bounces: number;
      stuck: boolean;
      sinceRelease: number;
    }
  | {
      kind: "trigger";
      elapsed: number;
      min: number;
      max: number;
      /** Lowest value seen after the trigger was fully pressed. */
      restAfter: number | null;
    }
  | {
      kind: "stick";
      elapsed: number;
      start: Vec2 | null;
      moved: boolean;
      range: StickResult["range"];
      sectors: number[];
      laps: number;
    }
  | {
      kind: "touchpad";
      elapsed: number;
      cells: number[];
      last: ({ id: number } & Vec2)[];
    };

interface Scratch {
  /** Previous frame, or null when it cannot be compared with. */
  previous: ControllerFrame | null;
  step: StepState;
  /** Stuck buttons: nobody waits for their release any more. */
  ignored: ButtonId[];
  /** Whether each stick completed a lap. Used to judge again when only rest is redone. */
  fullCircle: Record<StickId, boolean>;
  analogTriggers: boolean;
}

const newStats = (): AxisStats => ({
  sum: 0,
  min: Number.POSITIVE_INFINITY,
  max: Number.NEGATIVE_INFINITY,
});
const addSample = (stats: AxisStats, value: number, dt: number): AxisStats => ({
  sum: stats.sum + value * dt,
  min: Math.min(stats.min, value),
  max: Math.max(stats.max, value),
});

const newRest = (total = 0): Extract<StepState, { kind: "rest" }> => ({
  kind: "rest",
  total,
  measured: 0,
  down: [...BUTTONS],
  sticks: {
    left: { x: newStats(), y: newStats() },
    right: { x: newStats(), y: newStats() },
  },
  triggers: { l2: newStats(), r2: newStats() },
});

const enter = (step: Step | undefined): StepState => {
  switch (step?.kind) {
    case "button": {
      return {
        kind: "button",
        phase: "release",
        elapsed: 0,
        quiet: 0,
        index: 0,
        answered: 0,
        bounces: 0,
        stuck: false,
        sinceRelease: Number.POSITIVE_INFINITY,
      };
    }
    case "trigger": {
      return { kind: "trigger", elapsed: 0, min: 1, max: 0, restAfter: null };
    }
    case "stick": {
      return {
        kind: "stick",
        elapsed: 0,
        start: null,
        moved: false,
        range: emptyRange(),
        sectors: [],
        laps: 0,
      };
    }
    case "touchpad": {
      return { kind: "touchpad", elapsed: 0, cells: [], last: [] };
    }
    default: {
      return newRest();
    }
  }
};

/** After an interruption, the current request starts over with its full time. */
const restart = (state: StepState): StepState => {
  if (state.kind === "rest") {
    return newRest();
  }
  if (state.kind === "button") {
    return {
      ...state,
      phase: "release",
      elapsed: 0,
      quiet: 0,
      sinceRelease: Number.POSITIVE_INFINITY,
    };
  }
  if (state.kind === "touchpad") {
    return { ...state, last: [] };
  }
  return state;
};

const scratchOf = (session: Session) => session.scratch as Scratch;

/** Derives the fields the UI reads from the internal state. */
const present = (session: Session, scratch: Scratch): Session => {
  const { step } = scratch;
  let stepProgress = 0;
  let pulse: Session["pulse"] = null;
  let waitingRelease = false;

  if (session.phase === "done") {
    stepProgress = 1;
  } else if (step.kind === "rest") {
    stepProgress = step.measured / REST_MS;
  } else if (step.kind === "button") {
    waitingRelease = step.phase === "release";
    const index = Math.min(step.index, ASKS_PER_BUTTON - 1);
    const timeLeft = waitingRelease ? 1 : 1 - step.elapsed / ASK_MS;
    pulse = { index, total: ASKS_PER_BUTTON, timeLeft: clamp(timeLeft) };
    stepProgress = step.index / ASKS_PER_BUTTON;
  } else if (step.kind === "trigger") {
    stepProgress =
      Math.max(0, step.max) * (step.restAfter === null ? 0.5 : 0.8);
  } else if (step.kind === "stick") {
    stepProgress =
      (step.laps + step.sectors.length / STICK_SECTORS) / STICK_LAPS;
  } else {
    stepProgress = coverage(step.cells) / TOUCHPAD_COVERAGE_MIN;
  }

  return {
    ...session,
    stepProgress: clamp(stepProgress),
    pulse,
    waitingRelease,
    scratch,
  };
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));

const nextStep = (session: Session, scratch: Scratch): Session => {
  const index = session.index + 1;
  const done = index >= session.steps.length;
  return present(
    { ...session, index, phase: done ? "done" : session.phase },
    { ...scratch, step: enter(session.steps[index]) }
  );
};

// Rest

const advanceRest = (
  session: Session,
  scratch: Scratch,
  state: Extract<StepState, { kind: "rest" }>,
  previous: ControllerFrame,
  frame: ControllerFrame,
  dt: number
): Session => {
  const total = state.total + dt;
  const touched =
    frame.touches.length > 0 ||
    BUTTONS.some((b) => frame.presses[b] !== previous.presses[b]) ||
    STICKS.some(
      (id) =>
        Math.hypot(frame.sticks[id].x, frame.sticks[id].y) >
        REST_HAND_DEFLECTION
    );
  if (touched && total < REST_LIMIT_MS) {
    return present(session, { ...scratch, step: newRest(total) });
  }

  const stick = (id: StickId) => ({
    x: addSample(state.sticks[id].x, frame.sticks[id].x, dt),
    y: addSample(state.sticks[id].y, frame.sticks[id].y, dt),
  });
  const next = {
    ...state,
    total,
    measured: state.measured + dt,
    down: state.down.filter((button) => frame.buttons[button]),
    sticks: { left: stick("left"), right: stick("right") },
    triggers: {
      l2: addSample(state.triggers.l2, frame.triggers.l2, dt),
      r2: addSample(state.triggers.r2, frame.triggers.r2, dt),
    },
  };
  if (next.measured < REST_MS) {
    return present(session, { ...scratch, step: next });
  }

  const mean = (stats: AxisStats) => stats.sum / next.measured;
  const results = structuredClone(session.results);
  for (const button of BUTTONS) {
    const result = results.buttons[button];
    result.stuck = next.down.includes(button);
    if (result.verdict !== "untested") {
      result.verdict = judgeButton(result);
    }
  }
  for (const id of STICKS) {
    const { x, y } = next.sticks[id];
    const result = results.sticks[id];
    result.rest = {
      x: mean(x),
      y: mean(y),
      noise: Math.max(x.max - x.min, y.max - y.min) / 2,
    };
    // Redoing only rest changes the verdict of a stick already tested.
    if (result.verdict !== "untested") {
      result.verdict = judgeStick(result, scratch.fullCircle[id]);
    }
  }
  for (const id of TRIGGERS) {
    const result = results.triggers[id];
    result.rest = mean(next.triggers[id]);
    if (result.verdict !== "untested") {
      result.verdict = judgeTrigger(result);
    }
  }
  return nextStep(
    { ...session, results },
    { ...scratch, ignored: [...new Set([...scratch.ignored, ...next.down])] }
  );
};

// Buttons

const countBounces = ({
  dt,
  presses,
  sinceRelease,
  wasDown,
}: {
  dt: number;
  presses: number;
  sinceRelease: number;
  wasDown: boolean;
}): number => {
  // Presses that needed a release within this same gap between frames.
  const hidden = dt <= BOUNCE_MS ? presses - (wasDown ? 0 : 1) : 0;
  const repeated = presses > 0 && !wasDown && sinceRelease < BOUNCE_MS;
  return Math.max(0, hidden) + (repeated ? 1 : 0);
};

const advanceButton = (
  session: Session,
  scratch: Scratch,
  state: Extract<StepState, { kind: "button" }>,
  button: ButtonId,
  previous: ControllerFrame,
  frame: ControllerFrame,
  dt: number
): Session => {
  const wasDown = previous.buttons[button];
  const isDown = frame.buttons[button];
  const presses = Math.max(0, frame.presses[button] - previous.presses[button]);

  const sinceRelease = wasDown ? 0 : state.sinceRelease + dt;
  const bounces =
    scratch.analogTriggers && ANALOG_BUTTONS.has(button)
      ? 0
      : countBounces({ dt, presses, sinceRelease, wasDown });

  const base = {
    ...state,
    bounces: state.bounces + bounces,
    sinceRelease: isDown || presses > 0 ? 0 : sinceRelease,
    elapsed: state.elapsed + dt,
  };
  const ignored = scratch.ignored.filter((b) => frame.buttons[b]);

  if (state.phase === "ask") {
    const answered = presses > 0;
    if (!answered && base.elapsed < ASK_MS) {
      return present(session, { ...scratch, ignored, step: base });
    }
    const step: StepState = {
      ...base,
      phase: "release",
      elapsed: 0,
      quiet: 0,
      index: state.index + 1,
      answered: state.answered + (answered ? 1 : 0),
    };
    return present(session, { ...scratch, ignored, step });
  }

  const held = BUTTONS.filter((b) => frame.buttons[b] && !ignored.includes(b));
  const quiet = held.length > 0 || presses > 0 ? 0 : state.quiet + dt;
  const gaveUp = base.elapsed >= RELEASE_LIMIT_MS;
  if (quiet < RELEASE_SETTLE_MS && !gaveUp) {
    return present(session, { ...scratch, ignored, step: { ...base, quiet } });
  }

  const nextScratch = { ...scratch, ignored: [...ignored, ...held] };
  const stuck = state.stuck || (gaveUp && held.includes(button));
  if (state.index < ASKS_PER_BUTTON) {
    return present(session, {
      ...nextScratch,
      step: { ...base, phase: "ask", elapsed: 0, quiet: 0, stuck },
    });
  }

  const result = {
    asked: state.index,
    answered: state.answered,
    bounces: base.bounces,
    stuck: stuck || session.results.buttons[button].stuck,
  };
  const results: Results = {
    ...session.results,
    buttons: {
      ...session.results.buttons,
      [button]: { ...result, verdict: judgeButton(result) },
    },
  };
  return nextStep({ ...session, results }, nextScratch);
};

// Triggers

const advanceTrigger = (
  session: Session,
  scratch: Scratch,
  state: Extract<StepState, { kind: "trigger" }>,
  trigger: TriggerId,
  frame: ControllerFrame,
  dt: number
): Session => {
  const value = frame.triggers[trigger];
  const max = Math.max(state.max, value);
  const next = {
    ...state,
    elapsed: state.elapsed + dt,
    min: Math.min(state.min, value),
    max,
    restAfter:
      max >= TRIGGER_FULL_MIN && value < TRIGGER_FULL_MIN
        ? Math.min(state.restAfter ?? 1, value)
        : state.restAfter,
  };
  const moved = next.max - next.min >= MOVEMENT_MIN;
  const complete =
    next.restAfter !== null && next.restAfter <= TRIGGER_REST_MAX;
  const expired = next.elapsed >= (moved ? TRIGGER_LIMIT_MS : START_LIMIT_MS);
  if (!complete && !expired) {
    return present(session, { ...scratch, step: next });
  }

  const result = { rest: next.restAfter ?? next.min, max: next.max };
  const results: Results = {
    ...session.results,
    triggers: {
      ...session.results.triggers,
      [trigger]: { ...result, verdict: judgeTrigger(result) },
    },
  };
  return nextStep({ ...session, results }, scratch);
};

// Sticks

const advanceStick = (
  session: Session,
  scratch: Scratch,
  state: Extract<StepState, { kind: "stick" }>,
  stick: StickId,
  frame: ControllerFrame,
  dt: number
): Session => {
  const { x, y } = frame.sticks[stick];
  const start = state.start ?? { x, y };
  const moved =
    state.moved || Math.hypot(x - start.x, y - start.y) >= MOVEMENT_MIN;

  let { sectors, laps } = state;
  if (Math.hypot(x, y) >= STICK_EDGE_RADIUS) {
    const turn = (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1;
    const sector = Math.floor(turn * STICK_SECTORS) % STICK_SECTORS;
    if (!sectors.includes(sector)) {
      sectors = [...sectors, sector];
    }
    if (sectors.length === STICK_SECTORS) {
      laps += 1;
      sectors = [];
    }
  }
  const next = {
    ...state,
    elapsed: state.elapsed + dt,
    start,
    moved,
    sectors,
    laps,
    range: {
      minX: Math.min(state.range.minX, x),
      maxX: Math.max(state.range.maxX, x),
      minY: Math.min(state.range.minY, y),
      maxY: Math.max(state.range.maxY, y),
    },
  };
  const expired = next.elapsed >= (moved ? STICK_LIMIT_MS : START_LIMIT_MS);
  if (laps < STICK_LAPS && !expired) {
    return present(session, { ...scratch, step: next });
  }

  const result = {
    rest: session.results.sticks[stick].rest,
    // Resting off center is not range: with no movement, there was no response.
    range: moved ? next.range : emptyRange(),
  };
  const fullCircle = laps > 0;
  const results: Results = {
    ...session.results,
    sticks: {
      ...session.results.sticks,
      [stick]: { ...result, verdict: judgeStick(result, fullCircle) },
    },
  };
  return nextStep(
    { ...session, results },
    { ...scratch, fullCircle: { ...scratch.fullCircle, [stick]: fullCircle } }
  );
};

// Touchpad

const coverage = (cells: number[]) =>
  cells.length / (TOUCHPAD_COLUMNS * TOUCHPAD_ROWS);

const cellAt = ({ x, y }: Vec2): number => {
  const column = Math.min(
    TOUCHPAD_COLUMNS - 1,
    Math.max(0, Math.floor(x * TOUCHPAD_COLUMNS))
  );
  const row = Math.min(
    TOUCHPAD_ROWS - 1,
    Math.max(0, Math.floor(y * TOUCHPAD_ROWS))
  );
  return row * TOUCHPAD_COLUMNS + column;
};

const advanceTouchpad = (
  session: Session,
  scratch: Scratch,
  state: Extract<StepState, { kind: "touchpad" }>,
  frame: ControllerFrame,
  dt: number
): Session => {
  const cells = new Set(state.cells);
  for (const touch of frame.touches) {
    // A fast finger skips cells between frames. Join the points, but only within
    // one contact: over a dead area the contact drops, and the fault shows.
    const from = state.last.find((last) => last.id === touch.id) ?? touch;
    const points = TOUCHPAD_COLUMNS * 2;
    for (let i = 0; i <= points; i += 1) {
      cells.add(
        cellAt({
          x: from.x + ((touch.x - from.x) * i) / points,
          y: from.y + ((touch.y - from.y) * i) / points,
        })
      );
    }
  }
  const next = {
    ...state,
    elapsed: state.elapsed + dt,
    cells: cells.size === state.cells.length ? state.cells : [...cells],
    last: frame.touches,
  };
  const covered = coverage(next.cells);
  const expired =
    next.elapsed >= (covered > 0 ? TOUCHPAD_LIMIT_MS : START_LIMIT_MS);
  if (covered < TOUCHPAD_COVERAGE_MIN && !expired) {
    return present(session, { ...scratch, step: next });
  }

  const results: Results = {
    ...session.results,
    touchpad: { coverage: covered, verdict: judgeTouchpad(covered) },
  };
  return nextStep({ ...session, results }, scratch);
};

const advance = (session: Session, frame: ControllerFrame): Session => {
  if (session.phase !== "running") {
    return session;
  }
  const scratch = scratchOf(session);
  const { previous } = scratch;
  if (previous === frame) {
    return session;
  }

  const dt = previous ? frame.t - previous.t : 0;
  // First frame, reconnection or restarted source: the previous frame is no
  // baseline, because the press counts may have started over.
  if (!previous || dt < 0 || dt > MAX_FRAME_GAP_MS) {
    return present(session, {
      ...scratch,
      previous: frame,
      step: previous ? restart(scratch.step) : scratch.step,
    });
  }

  const now: Scratch = { ...scratch, previous: frame };
  const step = session.steps[session.index];
  const state = scratch.step;
  if (state.kind === "rest") {
    return advanceRest(session, now, state, previous, frame, dt);
  }
  if (state.kind === "button" && step.kind === "button") {
    return advanceButton(session, now, state, step.button, previous, frame, dt);
  }
  if (state.kind === "trigger" && step.kind === "trigger") {
    return advanceTrigger(session, now, state, step.trigger, frame, dt);
  }
  if (state.kind === "stick" && step.kind === "stick") {
    return advanceStick(session, now, state, step.stick, frame, dt);
  }
  if (state.kind === "touchpad") {
    return advanceTouchpad(session, now, state, frame, dt);
  }
  return session;
};

const createSession: DiagnosisEngine["createSession"] = ({
  capabilities = FULL_DUALSHOCK4,
  steps = stepsFor(capabilities),
} = {}) => {
  const scratch: Scratch = {
    previous: null,
    step: enter(steps[0]),
    ignored: [],
    fullCircle: { left: false, right: false },
    analogTriggers: capabilities.analogTriggers,
  };
  return present(
    {
      steps,
      index: 0,
      phase: steps.length === 0 ? "done" : "running",
      stepProgress: 0,
      pulse: null,
      waitingRelease: false,
      results: emptyResults(),
      scratch,
    },
    scratch
  );
};

/** Clears what will be redone. Skipping after this leaves it untested. */
const clearResults = (results: Results, steps: Step[]): Results => {
  const cleared = structuredClone(results);
  const blank = emptyResults();
  for (const step of steps) {
    if (step.kind === "button") {
      cleared.buttons[step.button] = blank.buttons[step.button];
    } else if (step.kind === "trigger") {
      cleared.triggers[step.trigger] = blank.triggers[step.trigger];
    } else if (step.kind === "stick") {
      cleared.sticks[step.stick] = {
        ...blank.sticks[step.stick],
        rest: results.sticks[step.stick].rest,
      };
    } else if (step.kind === "touchpad") {
      cleared.touchpad = blank.touchpad;
    }
  }
  return cleared;
};

export const engine: DiagnosisEngine = {
  createSession,
  advance,
  skip: (session) =>
    session.phase === "done" ? session : nextStep(session, scratchOf(session)),
  pause: (session) =>
    session.phase === "running" ? { ...session, phase: "paused" } : session,
  resume: (session) => {
    if (session.phase !== "paused") {
      return session;
    }
    const scratch = scratchOf(session);
    return present(
      { ...session, phase: "running" },
      { ...scratch, previous: null, step: restart(scratch.step) }
    );
  },
  retest: (session, steps) => {
    if (steps.length === 0) {
      return session;
    }
    const fresh = createSession({ steps });
    const { analogTriggers, fullCircle } = scratchOf(session);
    return {
      ...fresh,
      results: clearResults(session.results, steps),
      scratch: {
        ...scratchOf(fresh),
        analogTriggers,
        fullCircle,
      },
    };
  },
  buildReport,
};
