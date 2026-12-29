import {
  driveManually,
  stopSimulating,
  useSourceStore,
} from "@lab/controller/browser-manager";
import { createManualSource } from "@lab/controller/sources/manual";
import type { ManualSource } from "@lab/controller/sources/manual";
import { useControllerStore } from "@lab/controller/store";
import { useEffect, useRef } from "react";

/** How long a real controller gets to show up before the drawing takes over. */
const GRACE_MS = 800;
/** One that was already here gets longer: WebHID has to open it again. */
const RETURN_MS = 3000;

/** One for the page: it holds what the visitor's hands do. No I/O until driven. */
export const manual: ManualSource = createManualSource();

/**
 * The landing page works without a controller: visitors move the drawing. The
 * first press on a real one hands the page over to it, and unplugging it gives
 * the drawing back. While `demonstrating`, a simulated fault takes the stage even
 * from a real controller: its fault must never look like the visitor's.
 */
export const useLandingSource = (
  demonstrating: boolean
): { isReal: boolean } => {
  const mode = useSourceStore((state) => state.mode);
  const isReal = useControllerStore(
    ({ connection }) =>
      connection.status === "connected" &&
      connection.info.source !== "simulator"
  );
  const hadReal = useRef(false);
  const busy = useRef(demonstrating);

  useEffect(() => {
    // Coming from a simulation on another page: this page has its own.
    if (useSourceStore.getState().mode === "simulator") {
      driveManually(manual);
    }
    const giveBack = () => {
      if (useSourceStore.getState().mode === "manual") {
        stopSimulating();
      }
    };
    // Browsers announce a controller on its first press.
    const announced = () => {
      hadReal.current = true;
      if (!busy.current) {
        giveBack();
      }
    };
    window.addEventListener("gamepadconnected", announced);
    return () => {
      window.removeEventListener("gamepadconnected", announced);
      giveBack();
    };
  }, []);

  useEffect(() => {
    busy.current = demonstrating;
    if (demonstrating) {
      driveManually(manual);
    } else if (hadReal.current && useSourceStore.getState().mode === "manual") {
      stopSimulating();
    }
  }, [demonstrating]);

  useEffect(() => {
    if (isReal) {
      hadReal.current = true;
    }
    if (isReal || mode !== "auto") {
      return;
    }
    const timer = setTimeout(
      () => {
        hadReal.current = false;
        driveManually(manual);
      },
      hadReal.current ? RETURN_MS : GRACE_MS
    );
    return () => clearTimeout(timer);
  }, [isReal, mode]);

  return { isReal };
};
