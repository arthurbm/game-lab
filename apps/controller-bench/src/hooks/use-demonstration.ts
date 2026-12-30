import { simulate } from "@lab/controller/browser-manager";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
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

/**
 * Replaces the controller with a simulated one and starts the test as soon as it
 * reads. Outlives the page that called it: the click may lead to another page.
 * Returns how to give up waiting, or null when it has already started.
 */
export const demonstrate = (
  fault: SimulatedFault,
  model?: SimulatedModel
): (() => void) | null => {
  useTestStore.getState().reset();
  simulate(fault, model);
  if (startIfSimulated()) {
    return null;
  }
  const stop = useControllerStore.subscribe(() => {
    if (startIfSimulated()) {
      stop();
    }
  });
  return stop;
};

/** `demonstrate` for the page itself: leaving it before the start cancels it. */
export const useDemonstration = () => {
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => () => cancel.current?.(), []);
  return useCallback((fault: SimulatedFault, model?: SimulatedModel) => {
    cancel.current?.();
    cancel.current = demonstrate(fault, model);
  }, []);
};
