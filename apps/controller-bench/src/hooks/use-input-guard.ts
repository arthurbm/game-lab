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
 * The system uses the touchpad as a mouse, and Steam turns buttons into keys.
 * Drops clicks, keys and scrolling that arrive together with the controller, so
 * testing a part never operates the page. Only changes count: a stuck button
 * does not block the real mouse and keyboard. A simulated controller sends the
 * system nothing, so it never blocks them either.
 */
export const useInputGuard = () => {
  useEffect(() => {
    let lastActivity = -Infinity;
    const unsubscribe = useControllerStore.subscribe((state, previous) => {
      const { connection, frame } = state;
      const before = previous.frame;
      const simulated =
        connection.status === "connected" &&
        connection.info.source === "simulator";
      if (frame === before || simulated) {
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
