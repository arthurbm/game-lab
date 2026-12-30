/**
 * The print on the start page. Invented readings, and it says so. It has a fault,
 * because finding one is what the print is for.
 */

import { simulatedInfo } from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";

import { emptyResults } from "@/diagnosis/results";

import { plateOf } from "./plate";
import type { Plate } from "./plate";

export const samplePlate = (model: SimulatedModel = "dualshock4"): Plate => {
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
  const range = { maxX: 1, maxY: 1, minX: -1, minY: -1 };
  results.sticks = {
    left: {
      range,
      rest: { noise: 0.008, x: 0.15, y: -0.1 },
      verdict: "out-of-spec",
    },
    right: {
      range,
      rest: { noise: 0.008, x: -0.02, y: 0.01 },
      verdict: "approved",
    },
  };
  if (touchpad) {
    results.touchpad = { coverage: 0.93, verdict: "approved" };
  }
  return plateOf({ controller, results });
};
