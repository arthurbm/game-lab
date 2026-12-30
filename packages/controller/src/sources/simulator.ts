/** A simulated controller that plays by itself, on the server and in the browser. */

import { Effect, Queue, Stream } from "effect";

import { emptyFrame } from "../contract";
import type {
  ButtonId,
  ControllerFrame,
  ControllerInfo,
  StreamEvent,
} from "../contract";
import { FRAME_INTERVAL_MS } from "../frame-pacer";
import { bounces, isDead, leftStickReading, r2Reading } from "./faults";
import type { SimulatedFault } from "./faults";
import { limitFrame, simulatedInfo } from "./simulated-models";
import type { SimulatedModel } from "./simulated-models";
import type { ControllerSource } from "./source";

/**
 * The cycle lets a whole guided test finish without hardware. The quiet part
 * fits the rest measurement (3 s) and is shorter than the time limit of one
 * request (5 s). The active part fits the limit of the rest measurement (10 s),
 * so it always finds a pause.
 */
const QUIET_MS = 3300;
const TAPS_PER_BURST = 8;
/** One round in which every button goes down once. It leaves 190 ms with all of
 *  them released, more than the 150 ms the test waits before asking again. */
const TAP_MS = 750;
const BURST_MS = TAPS_PER_BURST * TAP_MS;
const CYCLE_MS = QUIET_MS + BURST_MS;

const SLOT_MS = 200;
const PRESS_MS = 160;
/** A bouncing contact opens and closes again this long after going down. */
const BOUNCE_AFTER_MS = 25;
const SLOTS: ButtonId[][] = [
  ["cross", "dpadUp", "l1", "share", "ps", "l3"],
  ["circle", "square", "dpadLeft", "dpadRight", "l2", "r2"],
  ["triangle", "dpadDown", "r1", "options", "r3", "touchpad"],
];
const LAPS_PER_BURST = 8;
/** Times the fingers sweep the touchpad per burst. */
const SWIPES_PER_BURST = 4;
/** Each finger covers half of the touchpad, in three rows. */
const ROWS_PER_FINGER = 3;

/** A DualShock 4 over USB sends a report every 4 ms. */
const SAMPLE_MS = 4;

/** Back and forth from 0 to 1 to 0. */
const wave = (phase: number) => 1 - Math.abs(2 * phase - 1);

const simulateButtons = (
  frame: ControllerFrame,
  cycle: number,
  burst: number,
  fault: SimulatedFault
) => {
  for (const [index, buttons] of SLOTS.entries()) {
    const sinceSlot = burst - index * SLOT_MS;
    const at = sinceSlot % TAP_MS;
    const down = sinceSlot >= 0 && at < PRESS_MS;
    const taps = sinceSlot >= 0 ? Math.floor(sinceSlot / TAP_MS) + 1 : 0;
    const pressed = cycle * TAPS_PER_BURST + taps;
    for (const button of buttons) {
      if (isDead(button, fault)) {
        continue;
      }
      frame.buttons[button] = down;
      frame.presses[button] = pressed;
      if (bounces(button, fault)) {
        const settled = taps > 0 && at < BOUNCE_AFTER_MS ? 1 : 0;
        frame.presses[button] = pressed * 2 - settled;
      }
    }
    if (down && buttons.includes("l2")) {
      // Trapezoid: spends part of the time at the bottom of its travel.
      const value = Math.min(1, wave(at / PRESS_MS) * 1.5);
      frame.triggers = { l2: value, r2: value };
    }
  }
  frame.triggers.r2 = r2Reading(frame.triggers.r2, fault);
};

const simulateSticksAndTouches = (
  frame: ControllerFrame,
  elapsed: number,
  cycle: number,
  burst: number
) => {
  if (burst < 0) {
    // Flicker of one step of the 8-bit converter, as on the real controller.
    const flicker = (seed: number) =>
      Math.sin(elapsed / 37 + seed) > 0.6 ? 1 / 128 : 0;
    frame.sticks = {
      left: { x: flicker(0), y: flicker(2) },
      right: { x: -flicker(4), y: flicker(5) },
    };
    return;
  }
  const progress = burst / BURST_MS;
  const angle = progress * LAPS_PER_BURST * 2 * Math.PI;
  // Leaves the center and returns to it in 5% of the time.
  const radius = Math.min(1, progress * 20, (1 - progress) * 20);
  const x = Math.cos(angle) * radius;
  const y = Math.sin(angle) * radius;
  frame.sticks = { left: { x, y }, right: { x: -x, y } };

  const swipe = Math.floor(progress * SWIPES_PER_BURST);
  const path = ((progress * SWIPES_PER_BURST) % 1) * ROWS_PER_FINGER;
  const row = Math.min(Math.floor(path), ROWS_PER_FINGER - 1);
  const along = path - row;
  const touchX = row % 2 === 0 ? along : 1 - along;
  const touchY = (row + 0.5) / (ROWS_PER_FINGER * 2);
  const touchId = (cycle * SWIPES_PER_BURST + swipe) * 2;
  frame.touches = [
    { id: touchId, x: touchX, y: touchY },
    { id: touchId + 1, x: 1 - touchX, y: touchY + 0.5 },
  ];
};

/** Slow sway. The gyroscope is the derivative of the angles. */
export const simulatedMotion = (elapsed: number): ControllerFrame["motion"] => {
  const pitch = 0.35 * Math.sin(elapsed / 1400);
  const roll = 0.5 * Math.sin(elapsed / 1900);
  const degreesPerSecond = (180 / Math.PI) * 1000;
  return {
    accel: {
      x: Math.sin(roll) * Math.cos(pitch),
      y: Math.cos(roll) * Math.cos(pitch),
      z: Math.sin(pitch),
    },
    gyro: {
      x: (0.35 / 1400) * Math.cos(elapsed / 1400) * degreesPerSecond,
      y: 0,
      z: (0.5 / 1900) * Math.cos(elapsed / 1900) * degreesPerSecond,
    },
  };
};

/** The simulated controller `elapsed` ms after starting. Pure. */
export const simulatedFrame = (
  elapsed: number,
  fault: SimulatedFault
): ControllerFrame => {
  const frame = emptyFrame();
  const cycle = Math.floor(elapsed / CYCLE_MS);
  const burst = (elapsed % CYCLE_MS) - QUIET_MS;
  simulateButtons(frame, cycle, burst, fault);
  simulateSticksAndTouches(frame, elapsed, cycle, burst);
  frame.sticks.left = leftStickReading(frame.sticks.left, fault);
  frame.motion = simulatedMotion(elapsed);
  frame.t = elapsed;
  return frame;
};

/** Made-up arrival times after `from`, up to and including `to`. */
export const simulatedSamples = (from: number, to: number): number[] => {
  const samples: number[] = [];
  const first = Math.floor(from / SAMPLE_MS) + 1;
  for (let index = first; index * SAMPLE_MS <= to; index += 1) {
    samples.push(index * SAMPLE_MS);
  }
  return samples;
};

export const SIMULATED_INFO: ControllerInfo = simulatedInfo("dualshock4");

/**
 * Connects at once, then sends what `read` returns, at screen rate. `info` is
 * asked every time: when its answer changes, another controller has connected.
 */
export const simulatedEvents = (
  read: (t: number, start: number) => ControllerFrame,
  info: () => ControllerInfo = () => SIMULATED_INFO
): Stream.Stream<StreamEvent> =>
  Stream.callback<StreamEvent>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        let connected = info();
        Queue.offerUnsafe(queue, { info: connected, type: "connected" });
        const start = performance.now();
        let previous = start;
        return setInterval(() => {
          const current = info();
          if (current !== connected) {
            connected = current;
            Queue.offerUnsafe(queue, { info: current, type: "connected" });
          }
          const t = performance.now();
          const samples = simulatedSamples(previous, t);
          previous = t;
          const frame = limitFrame(
            { ...read(t, start), samples, t },
            current.capabilities
          );
          Queue.offerUnsafe(queue, { frame, type: "frame" });
        }, FRAME_INTERVAL_MS);
      }),
      (timer) => Effect.sync(() => clearInterval(timer))
    )
  );

export interface SimulatorSource extends ControllerSource {
  /** Another controller or another fault, starting from its first moment. */
  set: (fault: SimulatedFault, model: SimulatedModel) => void;
}

export const createSimulatorSource = (
  initialFault: SimulatedFault = "none",
  initialModel: SimulatedModel = "dualshock4"
): SimulatorSource => {
  let fault = initialFault;
  let model = initialModel;
  /** When what is playing began, and the run of `events` it belongs to. */
  let origin = 0;
  let run: number | null = null;
  return {
    events: simulatedEvents(
      (t, start) => {
        if (run !== start) {
          run = start;
          origin = t;
        }
        return simulatedFrame(t - origin, fault);
      },
      () => simulatedInfo(model)
    ),
    id: "simulator",
    set: (nextFault, nextModel) => {
      fault = nextFault;
      model = nextModel;
      run = null;
    },
  };
};
