import type { ControllerFrame } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { useEffect, useRef } from "react";

/**
 * Entrega o frame mais recente no máximo uma vez por quadro da tela.
 * Escreva em refs aqui dentro, nunca em estado do React.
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
