import { describe, expect, test } from "bun:test";

import type { ControllerFrame } from "@lab/controller/contract";

import {
  advanceSignal,
  judgeSignal,
  signalProgress,
  startSignal,
  stripColumns,
} from "./signal-check";

const every = (interval: number, count: number, from = 0) =>
  Array.from({ length: count }, (_, index) => from + index * interval);

const sticksAt = (turns: number): ControllerFrame["sticks"] => ({
  left: {
    x: Math.cos(turns * 2 * Math.PI),
    y: Math.sin(turns * 2 * Math.PI),
  },
  right: { x: 0, y: 0 },
});

/**
 * Screen frames every 16 ms. `reads` says whether a frame brought a reading and
 * `turns` how far the stick has turned by then.
 */
const run = (
  ms: number,
  reads: (t: number) => boolean,
  turns = (t: number) => t / 1000
) => {
  let check = startSignal();
  let shown = 0;
  for (let t = 16; t <= ms; t += 16) {
    if (reads(t)) {
      shown = turns(t);
    }
    check = advanceSignal(check, {
      samples: reads(t) ? [t] : [],
      sticks: sticksAt(shown),
      t,
    });
  }
  return check;
};

/** A hand that rests for two seconds, and how far it had turned by then. */
const stopped = (t: number) => t > 4000 && t < 6000;

const turns = (t: number) => (t <= 4000 ? t : t - 2000) / 1000;

/** Readings every 4 ms, with `count` gaps of 40 ms. */
const withGaps = (count: number) => {
  const arrivals: number[] = [];
  let t = 0;
  for (let index = 0; index < 2400; index += 1) {
    t += index > 0 && index <= count * 100 && index % 100 === 0 ? 40 : 4;
    arrivals.push(t);
  }
  return judgeSignal(arrivals).finding;
};

describe("signal check", () => {
  test("waits until a stick turns", () => {
    const check = startSignal();
    const still = {
      samples: [16],
      sticks: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } },
      t: 16,
    };
    expect(advanceSignal(check, still)).toBe(check);
  });

  test("ten even seconds arrive evenly", () => {
    const check = run(10_100, () => true);
    expect(check.phase).toBe("done");
    expect(check.result).toMatchObject({
      finding: "even",
      stability: { gaps: 0, medianIntervalMs: 16 },
    });
  });

  test("a silence while the stick kept turning is a gap", () => {
    const check = run(12_000, (t) => t < 4000 || t > 4300);
    expect(check.result?.finding).toBe("drops");
    expect(check.result?.stability?.gaps).toBe(1);
  });

  test("a hand that stopped is not a gap, and does not count as time", () => {
    const paused = run(10_500, (t) => !stopped(t), turns);
    expect(paused.phase).toBe("recording");
    expect(signalProgress(paused)).toBeLessThan(0.9);
    const done = run(12_500, (t) => !stopped(t), turns);
    expect(done.result).toMatchObject({
      finding: "even",
      stability: { gaps: 0 },
    });
  });

  test("too few readings give no verdict", () => {
    const check = run(31_000, (t) => t < 1000);
    expect(check.phase).toBe("done");
    expect(check.result?.finding).toBe("not-enough");
    expect(judgeSignal([]).finding).toBe("not-enough");
    expect(judgeSignal(every(200, 51)).finding).toBe("not-enough");
  });

  test("one late frame is tolerated, several short gaps are not", () => {
    expect(withGaps(1)).toBe("even");
    expect(withGaps(10)).toBe("short-gaps");
  });
});

test("the strip shows a gap in every slice it covers", () => {
  const strip = stripColumns([0, 10, 20, 3500, 3510], 10);
  expect(strip).toEqual([3480, 3480, 3480, 3480, 0, 0, 0, 0, 0, 0]);
  expect(stripColumns([], 3)).toEqual([0, 0, 0]);
});
