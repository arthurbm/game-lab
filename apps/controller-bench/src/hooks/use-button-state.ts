import type { ButtonId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";

/** Changes only when the button does, not on every frame. */
export const usePressed = (button: ButtonId) =>
  useControllerStore((state) => state.frame.buttons[button]);

export const usePresses = (button: ButtonId, baseline: number) => {
  const total = useControllerStore((state) => state.frame.presses[button]);
  // A reopened reading starts from zero: the old mark no longer applies.
  return total >= baseline ? total - baseline : total;
};
