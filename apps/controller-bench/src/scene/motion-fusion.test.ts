import { describe, expect, test } from "bun:test";

import type { Vec3 } from "@lab/controller/contract";
import { Quaternion, Vector3 } from "three";

import { MotionFusion } from "./motion-fusion";

const LEVEL: Vec3 = { x: 0, y: 1, z: 0 };
const STILL: Vec3 = { x: 0, y: 0, z: 0 };

const run = (
  fusion: MotionFusion,
  from: number,
  seconds: number,
  accel: Vec3,
  gyro: Vec3
) => {
  const frames = Math.round(seconds * 100);
  for (let i = 1; i <= frames; i += 1) {
    fusion.update({ t: from + i * 10, motion: { accel, gyro } });
  }
  return from + frames * 10;
};

const axis = (fusion: MotionFusion, x: number, y: number, z: number) =>
  new Vector3(x, y, z).applyQuaternion(fusion.read(new Quaternion()));

const angle = (fusion: MotionFusion) =>
  (new Quaternion().angleTo(fusion.read(new Quaternion())) * 180) / Math.PI;

describe("MotionFusion", () => {
  test("level on a table stays at the rest position", () => {
    const fusion = new MotionFusion();
    run(fusion, 0, 1, LEVEL, STILL);
    expect(angle(fusion)).toBeLessThan(0.1);
  });

  test("gravity sets the tilt", () => {
    const fusion = new MotionFusion();
    // Right side down: gravity shows up on -x.
    run(fusion, 0, 4, { x: -0.5, y: Math.sqrt(0.75), z: 0 }, STILL);
    expect(axis(fusion, 1, 0, 0).y).toBeCloseTo(-0.5, 2);
  });

  test("the gyroscope responds at once", () => {
    const fusion = new MotionFusion();
    const t = run(fusion, 0, 0.1, LEVEL, STILL);
    // 90 degrees/s on the y axis for 0.2 s: the front turns left.
    run(fusion, t, 0.2, LEVEL, { x: 0, y: 90, z: 0 });
    expect(angle(fusion)).toBeGreaterThan(15);
    expect(axis(fusion, 1, 0, 0).z).toBeLessThan(-0.2);
  });

  test("gyroscope bias does not build up horizontal turn", () => {
    const fusion = new MotionFusion();
    run(fusion, 0, 60, LEVEL, { x: 0.3, y: 1.5, z: -0.4 });
    expect(angle(fusion)).toBeLessThan(1);
  });

  test("recentring adopts the current pose as rest", () => {
    const fusion = new MotionFusion();
    const tilted = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };
    run(fusion, 0, 4, tilted, STILL);
    expect(angle(fusion)).toBeCloseTo(45, 0);
    fusion.recentre();
    expect(angle(fusion)).toBeLessThan(0.1);
  });

  test("survives a restarted clock and a frame with no reading", () => {
    const fusion = new MotionFusion();
    run(fusion, 1000, 1, LEVEL, STILL);
    fusion.update({ t: 0, motion: { accel: STILL, gyro: STILL } });
    run(fusion, 0, 1, LEVEL, STILL);
    expect(angle(fusion)).toBeLessThan(0.1);
  });
});
