import { describe, expect, test } from "bun:test";

import { runSimulatedTest } from "@/components/landing/simulated-test";
import type { Report } from "@/diagnosis/contract";
import { goodReport, killButtons } from "@/reports/fixtures";

import { findingsOf } from "./findings";
import { plateOf } from "./plate";

const words = (report: Report) =>
  findingsOf(report).map(({ name, number, reason }) => [number, name, reason]);

describe("findings on the print", () => {
  test("nothing on a healthy controller", () => {
    expect(findingsOf(goodReport())).toEqual([]);
  });

  test("the faults of the simulated controller, in words", () => {
    expect(words(runSimulatedTest("stick-drift"))).toEqual([
      [1, "Left stick", "18% off center"],
    ]);
    expect(words(runSimulatedTest("dead-ps-button"))).toEqual([
      [1, "PS button", "no response"],
    ]);
    expect(words(runSimulatedTest("sticky-trigger"))).toEqual([
      [1, "R2 travel", "still reads 14% when released"],
    ]);
  });

  test("the worst comes first and numbers follow that order", () => {
    const report = killButtons(goodReport(), ["ps"]);
    report.results.sticks.left = {
      range: { maxX: 1, maxY: 1, minX: -0.7, minY: -0.8 },
      rest: { noise: 0.01, x: 0, y: 0 },
      verdict: "out-of-spec",
    };
    expect(words(report)).toEqual([
      [1, "PS button", "no response"],
      [2, "Left stick", "only 70% of the reach to the left"],
    ]);
  });

  test("a print still on the press has none yet", () => {
    const { controller, results } = killButtons(goodReport(), ["ps"]);
    const { findings } = plateOf({
      controller,
      pending: [{ kind: "touchpad" }],
      results,
    });
    expect(findings).toEqual([]);
  });
});
