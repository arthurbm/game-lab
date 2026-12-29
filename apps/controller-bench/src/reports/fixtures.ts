/** Reports for the tests. */

import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { ButtonId, ControllerInfo } from "@lab/controller/contract";

import type { Report } from "@/diagnosis/contract";
import { engine } from "@/diagnosis/engine";

/** A linux DualShock 4 with every input approved. `minute` sets date and id. */
export const goodReport = (
  minute = 0,
  controller: Partial<ControllerInfo> = {}
): Report => {
  const session = engine.createSession({ steps: [] });
  const { results } = session;
  for (const button of BUTTONS) {
    results.buttons[button] = {
      answered: 3,
      asked: 3,
      bounces: 0,
      stuck: false,
      verdict: "approved",
    };
  }
  results.touchpad = { coverage: 0.9, verdict: "approved" };
  for (const id of ["l2", "r2"] as const) {
    results.triggers[id] = { max: 1, rest: 0, verdict: "approved" };
  }
  for (const id of ["left", "right"] as const) {
    results.sticks[id] = {
      range: { maxX: 1, maxY: 1, minX: -1, minY: -1 },
      rest: { noise: 0.01, x: 0.02, y: 0 },
      verdict: "approved",
    };
  }
  return engine.buildReport(
    session,
    {
      battery: { charging: true, level: 0.5 },
      capabilities: FULL_DUALSHOCK4,
      connection: "usb",
      firmwareVersion: null,
      hardwareVersion: "0xb408",
      model: "dualshock4",
      name: "Wireless Controller",
      source: "linux",
      ...controller,
    },
    new Date(2026, 11, 28, 18, minute, 0)
  );
};

export const killButtons = (report: Report, buttons: ButtonId[]): Report => {
  for (const button of buttons) {
    report.results.buttons[button] = {
      answered: 0,
      asked: 3,
      bounces: 0,
      stuck: false,
      verdict: "no-response",
    };
  }
  return report;
};
