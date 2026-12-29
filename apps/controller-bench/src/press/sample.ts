/**
 * The print on the start page. Invented readings, and it says so. It has a fault,
 * because finding one is what the print is for.
 */

import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";

import { emptyResults } from "@/diagnosis/results";

import { plateOf } from "./plate";
import type { Plate } from "./plate";

export const samplePlate = (): Plate => {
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
  results.touchpad = { coverage: 0.93, verdict: "approved" };
  return plateOf({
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
    results,
  });
};
