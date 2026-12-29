import { expect, test } from "bun:test";

import type { Vec2 } from "@lab/controller/contract";

import { measureRest, skipPush, startRest } from "./rest-measurement";

const DRIFT = { x: 0.15, y: -0.1 };
const PUSH = { x: -0.9, y: 0 };
const START = startRest(1);

type Feed = readonly Vec2[] | ((t: number) => readonly Vec2[]);

/** Feeds `sticks` for `ms`, 60 times a second, starting at `from`. */
const hold = (state = START, sticks: Feed = [DRIFT], from = 0, ms = 0) => {
  let next = state;
  for (let t = from; t <= from + ms; t += 16) {
    next = measureRest(
      next,
      typeof sticks === "function" ? sticks(t) : sticks,
      t
    );
  }
  return next;
};

const shaky = (t: number) => [{ x: t % 32 === 0 ? 0.1 : -0.1, y: 0 }];

const jumpy = (t: number) => [{ x: t % 960 === 0 ? 0.3 : 0, y: 0 }];

test("nothing happens until the stick is moved", () => {
  expect(hold(START, [DRIFT], 0, 9000)).toBe(START);
});

test("measures the mean after the stick is released", () => {
  const pushed = hold(START, [PUSH], 0, 300);
  expect(pushed.phase).toBe("settling");
  const done = hold(pushed, [DRIFT], 316, 3600);
  expect(done.phase).toBe("done");
  expect(done.rest?.[0].x).toBeCloseTo(0.15);
  expect(done.rest?.[0].y).toBeCloseTo(-0.1);
  expect(done.rest?.[0].noise).toBeCloseTo(0);
});

test("a hand that comes back restarts the measurement", () => {
  const pushed = hold(START, [PUSH], 0, 300);
  const half = hold(pushed, [DRIFT], 316, 1500);
  expect(half.phase).toBe("measuring");
  expect(measureRest(half, [{ x: 0.8, y: 0 }], 1900).phase).toBe("settling");
});

test("a stick held away from the center is not at rest", () => {
  const held = hold(START, [{ x: 0.7, y: 0 }], 0, 9000);
  expect(held.phase).toBe("settling");
});

test("with two sticks, both have to be moved, in any order", () => {
  const centered = { x: 0, y: 0 };
  const one = hold(startRest(2), [PUSH, centered], 0, 100);
  expect(one).toMatchObject({ phase: "waiting", pushed: [true, false] });
  const both = hold(one, [centered, PUSH], 116, 100);
  expect(both.phase).toBe("settling");
  const done = hold(both, [DRIFT, centered], 232, 3600);
  expect(done.rest).toHaveLength(2);
  expect(done.rest?.[0].x).toBeCloseTo(0.15);
  expect(done.rest?.[1].x).toBeCloseTo(0);
});

test("a stick that never holds still is measured, with its wavering", () => {
  const pushed = hold(START, [PUSH], 0, 300);
  const done = hold(pushed, shaky, 320, 5000);
  expect(done.phase).toBe("done");
  expect(done.rest?.[0].noise).toBeCloseTo(0.1);
});

test("a stick that jumps now and then does not restart forever", () => {
  const pushed = hold(START, [PUSH], 0, 300);
  const done = hold(pushed, jumpy, 320, 9000);
  expect(done.phase).toBe("done");
  expect(done.rest?.[0].noise).toBeCloseTo(0.15);
});

test("a gap in the readings does not count as time at rest", () => {
  const half = hold(hold(START, [PUSH], 0, 300), [DRIFT], 316, 1500);
  const after = measureRest(half, [DRIFT], 9000);
  expect(after.phase).toBe("measuring");
  expect(after.progress).toBeLessThan(0.7);
});

test("a device that shows one frame per second still finishes", () => {
  let state = measureRest(START, [PUSH], 0);
  for (let t = 1000; t <= 12_000; t += 1000) {
    state = measureRest(state, [DRIFT], t);
    if (state.phase === "done") {
      break;
    }
  }
  expect(state.rest?.[0].x).toBeCloseTo(0.15);
});

test("a stick that cannot be pushed is measured on request", () => {
  const asked = skipPush(START, [DRIFT], 0);
  expect(hold(asked, [DRIFT], 16, 3600).phase).toBe("done");
});
