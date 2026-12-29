import { describe, expect, test } from "bun:test";

import {
  background,
  braid,
  designFor,
  hatchBox,
  hatchCircle,
  leanOf,
  reachAt,
  rosette,
  threadsFor,
  wash,
} from "./geometry";
import type { Box, RosetteInput } from "./geometry";

const EXTREMES = [
  Number.NEGATIVE_INFINITY,
  -1e9,
  -1,
  -0.001,
  0,
  0.5,
  1,
  7,
  1e9,
  Number.POSITIVE_INFINITY,
  Number.NaN,
];
/** Coordinates are written with one decimal. */
const ROUNDING = 0.06;
const design = designFor("dualshock4|DualShock 4");
const box: Box = { height: 100, width: 300, x: 40, y: 70 };
const center = { x: 200, y: 200 };

/** Every point of an M, L or Q path. */
const pointsOf = (path: string) => {
  const numbers = (path.match(/-?[\d.]+|NaN|Infinity/gu) ?? []).map(Number);
  return Array.from({ length: numbers.length / 2 }, (_, i) => ({
    x: numbers[i * 2],
    y: numbers[i * 2 + 1],
  }));
};

const outsideBox = (path: string) =>
  pointsOf(path).filter(
    ({ x, y }) =>
      !(
        x >= box.x - ROUNDING &&
        x <= box.x + box.width + ROUNDING &&
        y >= box.y - ROUNDING &&
        y <= box.y + box.height + ROUNDING
      )
  );

const outsideCircle = (path: string, radius: number) =>
  pointsOf(path).filter(
    ({ x, y }) =>
      !(Math.hypot(x - center.x, y - center.y) <= radius + ROUNDING * 2)
  );

const stick = (value: number, rest = value): RosetteInput => ({
  reach: { down: value, left: value, right: value, up: value },
  rest: { noise: rest, x: rest, y: -rest },
});

const widest = (path: string) => {
  const xs = pointsOf(path).map(({ x }) => x);
  return { left: Math.min(...xs), right: Math.max(...xs) };
};

const middle = (path: string) => {
  const { left, right } = widest(path);
  return (left + right) / 2;
};

describe("rosette", () => {
  test("stays inside its circle for any reading", () => {
    for (const reach of EXTREMES) {
      for (const rest of EXTREMES) {
        const bands = rosette(stick(reach, rest), design, center, 100);
        for (const path of Object.values(bands)) {
          expect(path).not.toBe("");
          expect(outsideCircle(path, 100)).toEqual([]);
        }
      }
    }
  });

  test("the outline touches the reach measured in each direction", () => {
    const reach = { down: 0.9, left: 0.6, right: 1, up: 0.8 };
    expect(reachAt(reach, 0)).toBeCloseTo(1);
    expect(reachAt(reach, Math.PI / 2)).toBeCloseTo(0.9);
    expect(reachAt(reach, Math.PI)).toBeCloseTo(0.6);
    expect(reachAt(reach, -Math.PI / 2)).toBeCloseTo(0.8);
  });

  test("a short side shows only on that side", () => {
    const full = rosette(stick(1, 0), design, center, 100);
    const short = rosette(
      { ...stick(1, 0), reach: { down: 1, left: 0.5, right: 1, up: 1 } },
      design,
      center,
      100
    );
    expect(widest(short.outer).right).toBe(widest(full.outer).right);
    expect(widest(short.outer).left).toBeGreaterThan(
      widest(full.outer).left + 40
    );
  });

  test("drift moves the heart and not the edge", () => {
    const still = rosette(stick(1, 0), design, center, 100);
    const drifting = rosette(
      { ...stick(1, 0), rest: { noise: 0, x: 0.2, y: 0 } },
      design,
      center,
      100
    );
    expect(middle(drifting.core) - middle(still.core)).toBeGreaterThan(5);
    expect(Math.abs(middle(drifting.outer) - middle(still.outer))).toBeLessThan(
      2
    );
  });

  test("the lean has eight sides and none at the center", () => {
    expect(leanOf({ x: 0, y: 0 })).toBe(0);
    expect(leanOf({ x: 0, y: 0.1 })).toBe(2);
    expect(leanOf({ x: -0.1, y: 0 })).toBe(4);
    expect(leanOf({ x: Number.NaN, y: 0 })).toBe(0);
  });
});

describe("braid", () => {
  test("stays inside its box for any travel", () => {
    for (const rest of EXTREMES) {
      for (const max of EXTREMES) {
        for (const mirrored of [false, true]) {
          const path = braid({ max, rest }, design, box, mirrored);
          expect(outsideBox(path)).toEqual([]);
        }
      }
    }
  });

  test("runs from where the trigger rests to where it stops", () => {
    const travel = { max: 0.8, rest: 0.2 };
    expect(widest(braid(travel, design, box))).toEqual({
      left: 100,
      right: 280,
    });
    expect(widest(braid(travel, design, box, true))).toEqual({
      left: 100,
      right: 280,
    });
  });

  test("more travel has more threads, and none draws nothing", () => {
    expect(threadsFor({ max: 1, rest: 0 })).toBeGreaterThan(
      threadsFor({ max: 0.5, rest: 0 })
    );
    expect(braid({ max: 0, rest: 0 }, design, box)).toBe("");
  });
});

describe("wash", () => {
  test("stays inside its box for any coverage", () => {
    for (const coverage of EXTREMES) {
      const { fill, lines } = wash(coverage, design, box);
      expect(outsideBox(fill)).toEqual([]);
      expect(outsideBox(lines)).toEqual([]);
    }
  });

  test("covers the measured share", () => {
    expect(widest(wash(1, design, box).fill).right).toBe(340);
    const half = widest(wash(0.5, design, box).fill).right;
    expect(half).toBeGreaterThan(170);
    expect(half).toBeLessThanOrEqual(190);
    expect(wash(0, design, box).fill).toBe("");
  });
});

describe("background and hatching", () => {
  test("stay inside their areas", () => {
    expect(outsideBox(background(design, box))).toEqual([]);
    expect(outsideBox(hatchBox(box))).toEqual([]);
    expect(outsideCircle(hatchCircle(center, 80), 80)).toEqual([]);
  });
});
