import type { ControllerModel, SourceId } from "@lab/controller/contract";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import type { HidRequestResult } from "@lab/controller/sources/webhid";
import { useControllerStore } from "@lab/controller/store";
import { useControllerSource } from "@lab/controller/use-controller-source";

import { useHydrated } from "./use-hydrated";

/** How the page sees the controller source, with its idle and hydration rules. */
export interface ConnectionActions {
  /** The source in use, also while no controller is connected. */
  source: SourceId;
  /** This browser has WebHID. */
  canUseWebHid: boolean;
  /** Opens the browser's device list. Call it straight from a click. */
  connectHid: () => Promise<HidRequestResult>;
  /** By default, the last controller chosen, with every input working. */
  simulate: (fault?: SimulatedFault, model?: SimulatedModel) => void;
  /** What this page is simulating. null outside a simulation of its own. */
  simulation: { fault: SimulatedFault; model: SimulatedModel } | null;
  /** null when the page did not start the simulation, as with LAB_SIMULATOR. */
  stopSimulating: (() => void) | null;
}

/** Until a controller connects, only local development reads through Linux. */
const IDLE_SOURCE: SourceId = import.meta.env.DEV ? "linux" : "gamepad";

export const useConnectionActions = (): ConnectionActions => {
  const {
    canUseWebHid,
    connectHid,
    fault,
    mode,
    model,
    simulate,
    source,
    stopSimulating,
  } = useControllerSource();
  return {
    canUseWebHid,
    connectHid,
    simulate,
    simulation: mode === "simulator" && fault ? { fault, model } : null,
    source: source ?? IDLE_SOURCE,
    stopSimulating: mode === "auto" ? null : stopSimulating,
  };
};

/** Models that send more over WebHID than the browser's basic reading shows. */
const SENDS_MORE = new Set<ControllerModel>(["dualshock4", "dualsense"]);

/** Whether this controller could show more than it does now, and if not, why. */
export const useReadMore = (): "available" | "unsupported" | null => {
  const { canUseWebHid } = useConnectionActions();
  const hydrated = useHydrated();
  const model = useControllerStore(({ connection }) =>
    connection.status === "connected" && connection.info.source === "gamepad"
      ? connection.info.model
      : null
  );
  if (!(hydrated && model && SENDS_MORE.has(model))) {
    return null;
  }
  return canUseWebHid ? "available" : "unsupported";
};
