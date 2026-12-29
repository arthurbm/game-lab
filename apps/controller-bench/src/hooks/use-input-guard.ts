import { BUTTONS } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { useEffect } from "react";

const QUIET_MS = 350;
const EVENTS = [
  "pointerdown",
  "mousedown",
  "pointerup",
  "mouseup",
  "click",
  "auxclick",
  "contextmenu",
  "keydown",
  "keyup",
  "wheel",
] as const;

/**
 * O sistema usa o touchpad como mouse, e o Steam traduz botões em teclas.
 * Descarta cliques, teclas e rolagem que chegam junto com o controle, para
 * que testar uma peça nunca acione a página. Só mudança conta: um botão
 * preso não bloqueia o mouse e o teclado de verdade.
 */
export const useInputGuard = () => {
  useEffect(() => {
    let lastActivity = -Infinity;
    const unsubscribe = useControllerStore.subscribe(({ frame }, previous) => {
      const before = previous.frame;
      if (frame === before) {
        return;
      }
      const moved =
        frame.touches.length !== before.touches.length ||
        frame.touches.some((touch, i) => {
          const old = before.touches.at(i);
          return !old || old.x !== touch.x || old.y !== touch.y;
        });
      if (
        moved ||
        BUTTONS.some((b) => frame.buttons[b] !== before.buttons[b])
      ) {
        lastActivity = performance.now();
      }
    });
    const block = (event: Event) => {
      if (!event.isTrusted) {
        return;
      }
      if (performance.now() - lastActivity > QUIET_MS) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const options = { capture: true, passive: false };
    for (const name of EVENTS) {
      window.addEventListener(name, block, options);
    }
    return () => {
      unsubscribe();
      for (const name of EVENTS) {
        window.removeEventListener(name, block, options);
      }
    };
  }, []);
};
