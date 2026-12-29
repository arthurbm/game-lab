import { expect, test } from "bun:test";

import type { Vec2 } from "@lab/controller/contract";

import { START, measureRest } from "./rest-measurement";

const DRIFT = { x: 0.15, y: -0.1 };

/** Feeds `stick` for `ms`, 60 times a second, starting at `from`. */
const hold = (state = START, stick: Vec2 = DRIFT, from = 0, ms = 0) => {
  let next = state;
  for (let t = from; t <= from + ms; t += 16) {
    next = measureRest(next, stick, t);
  }
  return next;
};

test("nothing happens until the stick is moved", () => {
  expect(hold(START, DRIFT, 0, 9000)).toBe(START);
});

test("measures the mean after the stick is released", () => {
  const pushed = hold(START, { x: -0.9, y: 0 }, 0, 300);
  expect(pushed.phase).toBe("settling");
  const done = hold(pushed, DRIFT, 316, 3600);
  expect(done.phase).toBe("done");
  expect(done.rest?.x).toBeCloseTo(0.15);
  expect(done.rest?.y).toBeCloseTo(-0.1);
});

test("a hand that comes back restarts the measurement", () => {
  const pushed = hold(START, { x: -0.9, y: 0 }, 0, 300);
  const half = hold(pushed, DRIFT, 316, 1500);
  expect(half.phase).toBe("measuring");
  expect(measureRest(half, { x: 0.8, y: 0 }, 1900).phase).toBe("settling");
});

test("a stick held away from the center is not at rest", () => {
  const held = hold(START, { x: 0.7, y: 0 }, 0, 9000);
  expect(held.phase).toBe("settling");
});
