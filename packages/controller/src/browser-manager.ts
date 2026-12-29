/** The page's one source manager, wired to the store. Safe to import on the server. */

import { create } from "zustand";

import { emptyFrame } from "./contract";
import { SourceManager } from "./manager";
import type { SimulatedFault } from "./sources/faults";
import { createGamepadSource } from "./sources/gamepad";
import { createLinuxSource } from "./sources/linux";
import type { ManualSource } from "./sources/manual";
import type { SimulatedModel } from "./sources/simulated-models";
import { createSimulatorSource } from "./sources/simulator";
import { createWebHidSource } from "./sources/webhid";
import type { HidRequestResult } from "./sources/webhid";
import { useControllerStore } from "./store";

/** Who picks the source: the manager, the simulator button or the page itself. */
export type SourceMode = "auto" | "simulator" | "manual";

interface SourceState {
  mode: SourceMode;
  /** The fault given to `simulate`. null outside "simulator" mode. */
  fault: SimulatedFault | null;
  /** false on the server and until the page has started. */
  canUseWebHid: boolean;
}

const AUTOMATIC = { fault: null, mode: "auto" } as const;

export const useSourceStore = create<SourceState>()(() => ({
  ...AUTOMATIC,
  canUseWebHid: false,
}));

const webHid = createWebHidSource();
const gamepad = createGamepadSource();

const manager = new SourceManager(
  import.meta.env.DEV
    ? [createLinuxSource(), webHid, gamepad]
    : [webHid, gamepad],
  {
    apply: (event) => useControllerStore.getState().apply(event),
    reset: () =>
      useControllerStore.setState({
        connection: { status: "connecting" },
        frame: emptyFrame(),
      }),
  }
);

export const startReading = (): (() => void) => {
  useSourceStore.setState({ canUseWebHid: webHid.isSupported() });
  manager.start();
  return () => manager.stop();
};

/** Replaces the real controller with one that plays by itself. */
export const simulate = (
  fault: SimulatedFault = "none",
  model: SimulatedModel = "dualshock4"
): void => {
  manager.force(createSimulatorSource(fault, model));
  useSourceStore.setState({ fault, mode: "simulator" });
};

/** Replaces the real controller with one that the page moves. */
export const driveManually = (source: ManualSource): void => {
  manager.force(source);
  useSourceStore.setState({ fault: null, mode: "manual" });
};

/** Ends `simulate` or `driveManually` and goes back to the real controller. */
export const stopSimulating = (): void => {
  manager.release();
  useSourceStore.setState(AUTOMATIC);
};

/**
 * Asks for full access to a DualShock 4 or DualSense. Call it straight from a
 * click: the browser refuses otherwise. A granted controller also ends a
 * simulation.
 */
export const requestHidController = async (): Promise<HidRequestResult> => {
  const result = await webHid.request();
  if (result === "granted") {
    stopSimulating();
    manager.restart(webHid);
  }
  return result;
};

export const activeRumbler = () => manager.rumbler();
