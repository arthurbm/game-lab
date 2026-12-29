/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { choosePair, compareReports } from "./compare";
import { goodReport, killButtons } from "./fixtures";

const resting = (minute: number, x: number) => {
  const report = goodReport(minute);
  report.results.sticks.left = {
    ...report.results.sticks.left,
    rest: { noise: 0.01, x, y: 0 },
    verdict: "out-of-spec",
  };
  return report;
};

describe("comparison", () => {
  test("equal reports have no changes", () => {
    const { changes, unchanged } = compareReports(goodReport(0), goodReport(1));
    expect(changes).toEqual([]);
    expect(unchanged).toBe(23);
  });

  test("a number that improves shows even with the same verdict", () => {
    const { changes } = compareReports(resting(0, 0.18), resting(1, 0.14));
    expect(changes).toEqual([
      {
        after: "out-of-spec",
        before: "out-of-spec",
        metrics: [
          {
            after: 14,
            before: 18,
            delta: -4,
            id: "offCenter",
            trend: "better",
          },
        ],
        step: { kind: "stick", stick: "left" },
        trend: null,
      },
    ]);
  });

  test("less than one point is noise", () => {
    const { changes } = compareReports(resting(0, 0.181), resting(1, 0.184));
    expect(changes).toEqual([]);
  });

  test("a dead button is worse, and an untested one is only different", () => {
    const dead = killButtons(goodReport(1), ["ps"]);
    const worse = compareReports(goodReport(0), dead).changes;
    expect(worse[0]).toMatchObject({
      metrics: [{ after: 0, before: 3, delta: -3, id: "answered" }],
      trend: "worse",
    });
    const skipped = goodReport(1);
    skipped.results.touchpad = { coverage: 0, verdict: "untested" };
    const [change] = compareReports(goodReport(0), skipped).changes;
    expect(change).toMatchObject({
      metrics: [{ after: null, before: 90, delta: null }],
      trend: "different",
    });
  });
});

describe("choosing the pair", () => {
  const [a, b, c] = [goodReport(1), goodReport(2), goodReport(3)];
  const other = goodReport(4, { model: "dualsense" });
  const reports = [other, c, b, a];
  const ids = (chosen: { before?: string; after?: string }) => {
    const pair = choosePair(reports, chosen);
    return pair && [pair.before.id, pair.after.id];
  };

  test("defaults to the newest with an older one of the same model", () => {
    expect(ids({})).toEqual([b.id, c.id]);
    expect(ids({ after: b.id })).toEqual([a.id, b.id]);
    expect(ids({ before: a.id })).toEqual([a.id, c.id]);
    expect(ids({ after: a.id, before: c.id })).toEqual([c.id, a.id]);
  });

  test("ignores another model, and gives up without a pair", () => {
    expect(ids({ after: c.id, before: other.id })).toEqual([b.id, c.id]);
    expect(choosePair([other, a], {})).toBeNull();
  });
});
