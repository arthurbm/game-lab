/** The examples of the page. Fixed numbers, so the server can render them. */

import type { Vec2 } from "@lab/controller/contract";
import { simulatedInfo } from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";

import type { Report, StickResult } from "@/diagnosis/contract";
import { emptyResults, judgeStick } from "@/diagnosis/results";

const stick = (rest: Vec2): StickResult => {
  const measured = {
    range: { maxX: 1, maxY: 1, minX: -1, minY: -1 },
    rest: { ...rest, noise: 0.01 },
  };
  return { ...measured, verdict: judgeStick(measured, true) };
};

const sample = (
  id: string,
  left: Vec2,
  model: SimulatedModel = "dualshock4"
): Report => {
  const controller = simulatedInfo(model);
  const { analogTriggers, buttons, touchpad } = controller.capabilities;
  const results = emptyResults();
  for (const button of buttons) {
    results.buttons[button] = {
      answered: 3,
      asked: 3,
      bounces: 0,
      stuck: false,
      verdict: "approved",
    };
  }
  if (analogTriggers) {
    for (const trigger of ["l2", "r2"] as const) {
      results.triggers[trigger] = { max: 1, rest: 0, verdict: "approved" };
    }
  }
  if (touchpad) {
    results.touchpad = { coverage: 0.95, verdict: "approved" };
  }
  results.sticks = { left: stick(left), right: stick({ x: 0.01, y: 0.01 }) };
  return {
    controller,
    createdAt: "2026-12-12T15:00:00.000Z",
    id,
    results,
    schema: 2,
  };
};

export const BEFORE = sample("2026-12-12-120000", { x: 0.15, y: -0.1 });
export const AFTER = sample("2026-12-12-150000", { x: 0.02, y: -0.02 });

const DRIFTING: Vec2 = { x: 0.15, y: -0.1 };

/** A finished report on a drifting stick, the same 18% the page lets you feel. */
export const example = (model: SimulatedModel): Report =>
  sample("2026-12-12-120000", DRIFTING, model);
