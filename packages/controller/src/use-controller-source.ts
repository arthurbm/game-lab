import {
  driveManually,
  requestHidController,
  simulate,
  stopSimulating,
  useSourceStore,
} from "./browser-manager";
import type { SourceMode } from "./browser-manager";
import type { SourceId } from "./contract";
import type { SimulatedFault } from "./sources/faults";
import type { ManualSource } from "./sources/manual";
import type { SimulatedModel } from "./sources/simulated-models";
import type { HidRequestResult } from "./sources/webhid";
import { useControllerStore } from "./store";

export interface ControllerSourceControls {
  /** Where the current reading comes from. null with no controller connected. */
  source: SourceId | null;
  mode: SourceMode;
  /** The fault being simulated. null outside "simulator" mode. */
  fault: SimulatedFault | null;
  /** The simulated controller last chosen, on any page. */
  model: SimulatedModel;
  /** Whether to offer `connectHid`. Always false on the server. */
  canUseWebHid: boolean;
  /** Call it straight from a click: the browser refuses otherwise. */
  connectHid: () => Promise<HidRequestResult>;
  /** By default, the last controller chosen, without a fault. */
  simulate: (fault?: SimulatedFault, model?: SimulatedModel) => void;
  driveManually: (source: ManualSource) => void;
  /** Leaves both simulations and goes back to the real controller. */
  stopSimulating: () => void;
}

/**
 * Which source is in use, and how to change it. Needs useControllerStream
 * somewhere on the page. The functions are stable between renders.
 */
export const useControllerSource = (): ControllerSourceControls => {
  const source = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info.source : null
  );
  const state = useSourceStore();
  return {
    ...state,
    connectHid: requestHidController,
    driveManually,
    simulate,
    source,
    stopSimulating,
  };
};
