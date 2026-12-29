import { simulate } from "@lab/controller/browser-manager";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import { useControllerStore } from "@lab/controller/store";
import { useCallback, useEffect, useRef } from "react";

import { useTestStore } from "@/stores/test-session";

const startIfSimulated = () => {
  const { connection } = useControllerStore.getState();
  if (
    connection.status !== "connected" ||
    connection.info.source !== "simulator"
  ) {
    return false;
  }
  useTestStore.getState().run("start");
  return true;
};

/** Replaces the controller with a simulated one and starts at once: one click. */
export const useDemonstration = () => {
  const waiting = useRef<(() => void) | null>(null);
  useEffect(() => () => waiting.current?.(), []);
  return useCallback((fault: SimulatedFault) => {
    waiting.current?.();
    waiting.current = null;
    useTestStore.getState().reset();
    simulate(fault);
    if (startIfSimulated()) {
      return;
    }
    const stop = useControllerStore.subscribe(() => {
      if (startIfSimulated()) {
        stop();
      }
    });
    waiting.current = stop;
  }, []);
};
