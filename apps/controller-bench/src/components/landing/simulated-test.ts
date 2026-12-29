import { FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { ControllerInfo } from "@lab/controller/contract";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import { simulatedFrame } from "@lab/controller/sources/simulator";

import type { Report } from "@/diagnosis/contract";
import { engine } from "@/diagnosis/engine";

const INFO: ControllerInfo = {
  battery: null,
  capabilities: FULL_DUALSHOCK4,
  connection: "usb",
  firmwareVersion: null,
  hardwareVersion: null,
  model: "dualshock4",
  name: "DualShock 4",
  source: "simulator",
};
const FRAME_MS = 1000 / 60;
/** Far beyond a complete test. Only a bug would get here. */
const LIMIT_MS = 600_000;

/** The real guided test on the simulated controller, without the waiting. */
export const runSimulatedTest = (fault: SimulatedFault): Report => {
  let session = engine.createSession({ capabilities: FULL_DUALSHOCK4 });
  for (let t = 1; session.phase !== "done" && t < LIMIT_MS; t += FRAME_MS) {
    session = engine.advance(session, { ...simulatedFrame(t, fault), t });
  }
  return engine.buildReport(session, INFO, new Date());
};
