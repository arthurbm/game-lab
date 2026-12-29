import { describe, expect, test } from "bun:test";

import type { Vec2 } from "@lab/controller/contract";

import {
  advanceDrift,
  finishTurn,
  judgeDrift,
  measureNow,
  startDrift,
} from "./drift-check";
import type { DriftCheck } from "./drift-check";
import { outlinePoints } from "./edge-turn";

const CENTER = { x: 0, y: 0 };
const OFF = { x: 0.15, y: -0.1 };

/** Plays frames 60 times a second, like a controller held by a person. */
const play = (check: DriftCheck) => {
  let now = check;
  let t = 1000;
  const run = (ms: number, sticks: (progress: number) => [Vec2, Vec2]) => {
    const start = t;
    for (; t < start + ms; t += 16) {
      const [left, right] = sticks((t - start) / ms);
      now = advanceDrift(now, { sticks: { left, right }, t });
    }
    return now;
  };
  return { run };
};

const circle = (progress: number, radius = 1): Vec2 => ({
  x: Math.cos(progress * 2 * Math.PI) * radius,
  y: Math.sin(progress * 2 * Math.PI) * radius,
});

const rested = (rest: Vec2) => {
  const player = play(startDrift(["left", "right"]));
  player.run(300, () => [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ]);
  const check = player.run(3600, () => [rest, CENTER]);
  expect(check.phase).toBe("edge");
  return player;
};

describe("drift check", () => {
  test("a healthy pair of sticks passes", () => {
    const check = rested(CENTER).run(2200, (p) => [
      circle(p * 1.1),
      circle(p * 1.1),
    ]);
    expect(check.phase).toBe("done");
    expect(check.results).toMatchObject([
      { stick: "left", turned: true, verdict: "approved" },
      { stick: "right", turned: true, verdict: "approved" },
    ]);
  });

  test("a stick that rests off center fails, and the other does not", () => {
    const check = rested(OFF).run(2200, (p) => [
      circle(p * 1.1),
      circle(p * 1.1),
    ]);
    expect(check.results?.map(({ verdict }) => verdict)).toEqual([
      "out-of-spec",
      "approved",
    ]);
  });

  test("a stick that falls short ends by the time limit", () => {
    const check = rested(CENTER).run(21_000, (p) => [
      circle(p * 8, 0.7),
      circle(p * 8),
    ]);
    expect(check.phase).toBe("done");
    expect(check.results).toMatchObject([
      { turned: true, verdict: "out-of-spec" },
      { turned: true, verdict: "approved" },
    ]);
  });

  test("the way out to the edge does not leave a dent in the outline", () => {
    const check = rested(CENTER).run(3000, (p) => {
      const radius = Math.min(1, p * 8);
      return [circle(p * 1.5, radius), circle(p * 1.5, radius)];
    });
    expect(check.phase).toBe("done");
    expect(Math.min(...(check.results?.[0].outline ?? []))).toBeGreaterThan(
      0.85
    );
  });

  test("half a turn is not judged as a short stick", () => {
    const player = rested(CENTER);
    const check = finishTurn(
      player.run(800, (p) => [circle(p / 2), circle(p / 2)])
    );
    expect(check.results?.[0]).toMatchObject({
      moved: true,
      turned: false,
      verdict: "untested",
    });
  });

  test("drift is reported even without the turn", () => {
    const range = { maxX: 0, maxY: 0, minX: 0, minY: 0 };
    expect(judgeDrift({ range, rest: { ...OFF, noise: 0 } }, false)).toBe(
      "out-of-spec"
    );
  });

  test("resting off center is not movement", () => {
    const player = rested(OFF);
    const check = finishTurn(player.run(500, () => [OFF, CENTER]));
    expect(check.results?.[0]).toMatchObject({
      moved: false,
      range: { maxX: 0, minY: 0 },
    });
  });

  test("the turn cannot be finished before the rest is measured", () => {
    const check = startDrift(["left"]);
    expect(finishTurn(check)).toBe(check);
  });

  test("a stick that does not respond can be measured on request", () => {
    const frame = { sticks: { left: OFF, right: CENTER }, t: 984 };
    const player = play(measureNow(startDrift(["left"]), frame));
    expect(player.run(3600, () => [OFF, CENTER]).phase).toBe("edge");
  });
});

test("the outline skips directions nobody visited", () => {
  expect(outlinePoints([1, 0, 0.5, 0], 100)).toBe("100.0,0.0 -50.0,0.0");
});
