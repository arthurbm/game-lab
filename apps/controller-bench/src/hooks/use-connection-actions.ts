import type { ControllerModel, SourceId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";

import { useHydrated } from "./use-hydrated";

/**
 * The page's only door to the controller source. Placeholder: replace the body
 * with `useControllerSource()` from @lab/controller and keep this interface.
 */
export interface ConnectionActions {
  /** The source in use, also while no controller is connected. */
  source: SourceId;
  /** This browser has WebHID. */
  canUseWebHid: boolean;
  /** Opens the browser's device list. Rejects when nothing is chosen. */
  connectHid: () => Promise<void>;
  /** Without a fault, every input of the simulated controller works. */
  simulate: (fault?: string) => void;
  /** null when the page did not start the simulation, as with LAB_SIMULADOR. */
  stopSimulating: (() => void) | null;
}

/** Until a controller connects, only local development reads through Linux. */
const IDLE_SOURCE: SourceId = import.meta.env.DEV ? "linux" : "gamepad";

const notWired = () => {
  throw new Error("The browser controller source is not wired yet.");
};

export const useConnectionActions = (): ConnectionActions => {
  const connection = useControllerStore((state) => state.connection);
  const hydrated = useHydrated();
  return {
    canUseWebHid: hydrated && "hid" in navigator,
    connectHid: () => Promise.reject(new Error("WebHID is not wired yet.")),
    simulate: notWired,
    source:
      connection.status === "connected" ? connection.info.source : IDLE_SOURCE,
    stopSimulating: null,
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
