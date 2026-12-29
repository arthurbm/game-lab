import type { SimulatedFault } from "@lab/controller/sources/faults";
import {
  limitFrame,
  simulatedInfo,
} from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { simulatedFrame } from "@lab/controller/sources/simulator";

import type { Report } from "@/diagnosis/contract";
import { engine } from "@/diagnosis/engine";

const FRAME_MS = 1000 / 60;
/** Far beyond a complete test. Only a bug would get here. */
const LIMIT_MS = 600_000;

/** The real guided test on the simulated controller, without the waiting. */
export const runSimulatedTest = (
  fault: SimulatedFault,
  model: SimulatedModel = "dualshock4"
): Report => {
  const info = simulatedInfo(model);
  const { capabilities } = info;
  let session = engine.createSession({ capabilities });
  for (let t = 1; session.phase !== "done" && t < LIMIT_MS; t += FRAME_MS) {
    const frame = limitFrame(simulatedFrame(t, fault), capabilities);
    session = engine.advance(session, { ...frame, t });
  }
  return engine.buildReport(session, info, new Date());
};
