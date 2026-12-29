/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { analyzeSignal, keepRecent } from "./signal";

const every = (interval: number, count: number, from = 0) =>
  Array.from({ length: count }, (_, index) => from + index * interval);

describe("signal stability", () => {
  test("a perfectly even signal", () => {
    expect(analyzeSignal(every(4, 251))).toEqual({
      gaps: 0,
      jitterMs: 0,
      longestGapMs: 4,
      medianIntervalMs: 4,
      readings: 251,
      readingsPerSecond: 250,
    });
  });

  test("a gap is counted, and does not spoil the jitter", () => {
    const result = analyzeSignal([...every(4, 100), ...every(4, 100, 600)]);
    expect(result).toMatchObject({
      gaps: 1,
      jitterMs: 0,
      longestGapMs: 204,
      medianIntervalMs: 4,
    });
  });

  test("jitter is the mean distance from the median", () => {
    const result = analyzeSignal([0, 2, 8, 10, 16, 20]);
    // Intervals: 2, 6, 2, 6, 4.
    expect(result?.medianIntervalMs).toBe(4);
    expect(result?.jitterMs).toBeCloseTo(1.6);
  });

  test("a few ms of browser delay is not a gap", () => {
    expect(analyzeSignal([0, 4, 8, 28, 32, 36])?.gaps).toBe(0);
  });

  test("silence until now is a gap too", () => {
    const result = analyzeSignal(every(4, 101), { now: 900 });
    expect(result).toMatchObject({ gaps: 1, longestGapMs: 500 });
  });

  test("only the window counts, and too little is null", () => {
    expect(analyzeSignal(every(10, 100), { windowMs: 100 })?.readings).toBe(11);
    expect(analyzeSignal([])).toBeNull();
    expect(analyzeSignal([1, 2])).toBeNull();
    expect(analyzeSignal(every(4, 10), { now: 60_000 })).toBeNull();
  });
});

test("keepRecent drops what is old or from another clock", () => {
  expect(keepRecent([1, 50, 100], [140, 160], 100)).toEqual([100, 140, 160]);
  expect(keepRecent([90_000, 90_004], [10, 14])).toEqual([10, 14]);
});
