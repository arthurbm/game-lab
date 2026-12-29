import {
  driveManually,
  stopSimulating,
  useSourceStore,
} from "@lab/controller/browser-manager";
import { createManualSource } from "@lab/controller/sources/manual";
import type { ManualSource } from "@lab/controller/sources/manual";
import { useControllerStore } from "@lab/controller/store";
import { useEffect } from "react";

/** How long a real controller gets to show up before the drawing takes over. */
const GRACE_MS = 800;

/** One for the page: it holds what the visitor's hands do. No I/O until driven. */
export const manual: ManualSource = createManualSource();

/**
 * The landing page works without a controller: visitors move the drawing. The
 * first press on a real one hands the page over to it, and unplugging it gives
 * the drawing back.
 */
export const useLandingSource = (): { isReal: boolean } => {
  const mode = useSourceStore((state) => state.mode);
  const isReal = useControllerStore(
    ({ connection }) =>
      connection.status === "connected" &&
      connection.info.source !== "simulator"
  );

  useEffect(() => {
    // Coming from a simulation on another page: this page has its own.
    if (useSourceStore.getState().mode === "simulator") {
      driveManually(manual);
    }
    // Browsers announce a controller on its first press.
    const handOver = () => {
      if (useSourceStore.getState().mode === "manual") {
        stopSimulating();
      }
    };
    window.addEventListener("gamepadconnected", handOver);
    return () => {
      window.removeEventListener("gamepadconnected", handOver);
      handOver();
    };
  }, []);

  useEffect(() => {
    if (isReal || mode !== "auto") {
      return;
    }
    const timer = setTimeout(() => driveManually(manual), GRACE_MS);
    return () => clearTimeout(timer);
  }, [isReal, mode]);

  return { isReal };
};
