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
  for (let i = 1; i <= frames; i++) {
    fusion.update({ t: from + i * 10, motion: { accel, gyro } });
  }
  return from + frames * 10;
};

const axis = (fusion: MotionFusion, x: number, y: number, z: number) =>
  new Vector3(x, y, z).applyQuaternion(fusion.read(new Quaternion()));

const angle = (fusion: MotionFusion) =>
  (new Quaternion().angleTo(fusion.read(new Quaternion())) * 180) / Math.PI;

describe("MotionFusion", () => {
  test("nivelado na mesa fica na posição de descanso", () => {
    const fusion = new MotionFusion();
    run(fusion, 0, 1, LEVEL, STILL);
    expect(angle(fusion)).toBeLessThan(0.1);
  });

  test("a gravidade define a inclinação", () => {
    const fusion = new MotionFusion();
    // Lado direito para baixo: a gravidade aparece em -x.
    run(fusion, 0, 4, { x: -0.5, y: Math.sqrt(0.75), z: 0 }, STILL);
    expect(axis(fusion, 1, 0, 0).y).toBeCloseTo(-0.5, 2);
  });

  test("o giroscópio responde na hora", () => {
    const fusion = new MotionFusion();
    const t = run(fusion, 0, 0.1, LEVEL, STILL);
    // 90 graus/s no eixo y por 0,2 s: a frente vira para a esquerda.
    run(fusion, t, 0.2, LEVEL, { x: 0, y: 90, z: 0 });
    expect(angle(fusion)).toBeGreaterThan(15);
    expect(axis(fusion, 1, 0, 0).z).toBeLessThan(-0.2);
  });

  test("o desvio do giroscópio não acumula giro horizontal", () => {
    const fusion = new MotionFusion();
    run(fusion, 0, 60, LEVEL, { x: 0.3, y: 1.5, z: -0.4 });
    expect(angle(fusion)).toBeLessThan(1);
  });

  test("recentrar adota a pose atual como descanso", () => {
    const fusion = new MotionFusion();
    const tilted = { x: 0, y: Math.SQRT1_2, z: Math.SQRT1_2 };
    run(fusion, 0, 4, tilted, STILL);
    expect(angle(fusion)).toBeCloseTo(45, 0);
    fusion.recentre();
    expect(angle(fusion)).toBeLessThan(0.1);
  });

  test("aguenta relógio reiniciado e quadro sem leitura", () => {
    const fusion = new MotionFusion();
    run(fusion, 1000, 1, LEVEL, STILL);
    fusion.update({ t: 0, motion: { accel: STILL, gyro: STILL } });
    run(fusion, 0, 1, LEVEL, STILL);
    expect(angle(fusion)).toBeLessThan(0.1);
  });
});
