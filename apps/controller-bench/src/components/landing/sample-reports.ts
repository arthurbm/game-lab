/** The before and after example. Fixed numbers, so the server can render it. */

import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { Vec2 } from "@lab/controller/contract";

import type { Report, StickResult } from "@/diagnosis/contract";
import { emptyResults, judgeStick } from "@/diagnosis/results";

const stick = (rest: Vec2): StickResult => {
  const measured = {
    range: { maxX: 1, maxY: 1, minX: -1, minY: -1 },
    rest: { ...rest, noise: 0.01 },
  };
  return { ...measured, verdict: judgeStick(measured, true) };
};

const sample = (id: string, left: Vec2): Report => {
  const results = emptyResults();
  for (const button of BUTTONS) {
    results.buttons[button] = {
      answered: 3,
      asked: 3,
      bounces: 0,
      stuck: false,
      verdict: "approved",
    };
  }
  for (const trigger of ["l2", "r2"] as const) {
    results.triggers[trigger] = { max: 1, rest: 0, verdict: "approved" };
  }
  results.touchpad = { coverage: 0.95, verdict: "approved" };
  results.sticks = { left: stick(left), right: stick({ x: 0.01, y: 0.01 }) };
  return {
    controller: {
      battery: null,
      capabilities: FULL_DUALSHOCK4,
      connection: "usb",
      firmwareVersion: null,
      hardwareVersion: null,
      model: "dualshock4",
      name: "DualShock 4",
      source: "simulator",
    },
    createdAt: "2026-12-12T15:00:00.000Z",
    id,
    results,
    schema: 2,
  };
};

export const BEFORE = sample("2026-12-12-120000", { x: 0.15, y: -0.1 });
export const AFTER = sample("2026-12-12-150000", { x: 0.02, y: -0.02 });
