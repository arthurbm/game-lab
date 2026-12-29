import type { ControllerFrame } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { useEffect, useRef } from "react";

/**
 * Delivers the latest frame, at most once per screen refresh.
 * Write to refs in here, never to React state.
 */
export const useControllerFrame = (
  onFrame: (frame: ControllerFrame) => void
) => {
  const callback = useRef(onFrame);
  useEffect(() => {
    callback.current = onFrame;
  });

  useEffect(() => {
    let pending = 0;
    const flush = () => {
      pending = 0;
      callback.current(useControllerStore.getState().frame);
    };
    const unsubscribe = useControllerStore.subscribe((state, previous) => {
      if (state.frame !== previous.frame && pending === 0) {
        pending = requestAnimationFrame(flush);
      }
    });
    flush();
    return () => {
      unsubscribe();
      cancelAnimationFrame(pending);
    };
  }, []);
};
