/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { Effect, Stream } from "effect";

import { BUTTONS } from "../contract";
import type { ControllerFrame } from "../contract";
import { BOUNCING_BUTTON, DRIFT, STUCK_TRIGGER } from "./faults";
import type { SimulatedFault } from "./faults";
import { createManualSource } from "./manual";
import type { ManualSource } from "./manual";
import { simulatedFrame, simulatedSamples } from "./simulator";

const run = (fault: SimulatedFault) =>
  Array.from({ length: 700 }, (_, index) => simulatedFrame(index * 16, fault));

describe("simulator", () => {
  test("uses every input", () => {
    const frames = run("none");
    for (const button of BUTTONS) {
      expect(frames.some((frame) => frame.buttons[button])).toBe(true);
    }
    expect(frames.some((frame) => frame.touches.length === 2)).toBe(true);
    expect(Math.max(...frames.map((frame) => frame.triggers.r2))).toBe(1);
    expect(Math.min(...frames.map((frame) => frame.triggers.r2))).toBe(0);
  });

  test("the count follows the presses", () => {
    let downs = 0;
    let previous = false;
    for (const frame of run("none")) {
      if (frame.buttons.cross && !previous) {
        downs += 1;
      }
      previous = frame.buttons.cross;
      expect(frame.presses.cross).toBe(downs);
    }
  });

  test("dead-ps-button never fires the PS button", () => {
    const frames = run("dead-ps-button");
    expect(frames.some((f) => f.buttons.ps || f.presses.ps > 0)).toBe(false);
    expect(frames.some((f) => f.buttons.options)).toBe(true);
  });

  test("stick-drift rests off center and still reaches the edge", () => {
    const frames = run("stick-drift");
    const rest = frames[50].sticks.left;
    expect(Math.hypot(rest.x, rest.y)).toBeCloseTo(0.18, 1);
    expect(Math.hypot(frames[50].sticks.right.x)).toBeLessThan(0.02);
    expect(
      Math.max(...frames.map((frame) => frame.sticks.left.x))
    ).toBeGreaterThan(0.99);
  });

  test("sticky-trigger never returns to 0", () => {
    const values = run("sticky-trigger").map((frame) => frame.triggers);
    expect(Math.min(...values.map(({ r2 }) => r2))).toBe(STUCK_TRIGGER);
    expect(Math.min(...values.map(({ l2 }) => l2))).toBe(0);
  });

  test("bouncing-button counts two presses per tap, one after the other", () => {
    const healthy = run("none");
    let previous = 0;
    for (const [index, frame] of run("bouncing-button").entries()) {
      const count = frame.presses[BOUNCING_BUTTON];
      expect(count - previous).toBeOneOf([0, 1]);
      expect(frame.presses.circle).toBe(healthy[index].presses.circle);
      previous = count;
    }
    expect(previous).toBe((healthy.at(-1)?.presses[BOUNCING_BUTTON] ?? 0) * 2);
  });

  test("samples cover every instant once", () => {
    expect([...simulatedSamples(0, 9), ...simulatedSamples(9, 16)]).toEqual([
      4, 8, 12, 16,
    ]);
  });
});

/** The next few frames after doing something to the source. */
const framesAfter = async (
  source: ManualSource,
  action: () => void
): Promise<ControllerFrame[]> => {
  action();
  const events = await Effect.runPromise(
    source.events.pipe(Stream.take(4), Stream.runCollect)
  );
  return events.flatMap((event) =>
    event.type === "frame" ? [event.frame] : []
  );
};

describe("manual source", () => {
  test("press, release and the count", async () => {
    const source = createManualSource();
    const [frame] = await framesAfter(source, () => {
      source.press("circle", true);
      source.press("circle", false);
      source.press("circle", true);
      source.press("r2", true);
    });
    expect(frame.buttons).toMatchObject({ circle: true, r2: true });
    expect(frame.presses.circle).toBe(2);
    expect(frame.triggers.r2).toBe(1);
  });

  test("a released stick goes back to the drift, not to the center", async () => {
    const source = createManualSource("stick-drift");
    const [held] = await framesAfter(source, () =>
      source.moveStick("left", 1, 1)
    );
    expect(Math.hypot(held.sticks.left.x, held.sticks.left.y)).toBeCloseTo(1);
    const [released] = await framesAfter(source, () =>
      source.moveStick("left", 0, 0)
    );
    expect(released.sticks.left).toEqual({ ...DRIFT });
    const [healed] = await framesAfter(source, () => source.setFault("none"));
    expect(healed.sticks.left).toEqual({ x: 0, y: 0 });
  });

  test("the other faults", async () => {
    const source = createManualSource("dead-ps-button");
    const [dead] = await framesAfter(source, () => source.press("ps", true));
    expect([dead.buttons.ps, dead.presses.ps]).toEqual([false, 0]);

    source.setFault("sticky-trigger");
    const [sticky] = await framesAfter(source, () =>
      source.setTrigger("r2", 0)
    );
    expect(sticky.triggers.r2).toBe(STUCK_TRIGGER);
    expect(sticky.buttons.r2).toBe(false);

    source.setFault("bouncing-button");
    const bouncing = await framesAfter(source, () =>
      source.press(BOUNCING_BUTTON, true)
    );
    expect(bouncing.map((frame) => frame.presses[BOUNCING_BUTTON])).toEqual([
      1, 2, 2,
    ]);
  });
});
