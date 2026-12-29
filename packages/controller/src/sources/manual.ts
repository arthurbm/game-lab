/** A simulated controller that the page moves: drag a stick, press a button. */

import { emptyFrame } from "../contract";
import type { ButtonId, StickId, TriggerId, Vec2 } from "../contract";
import { clamp } from "../units";
import { bounces, isDead, leftStickReading, r2Reading } from "./faults";
import type { SimulatedFault } from "./faults";
import { simulatedInfo } from "./simulated-models";
import type { SimulatedModel } from "./simulated-models";
import { simulatedEvents, simulatedMotion } from "./simulator";
import type { ControllerSource } from "./source";

/** The controller turns "pressed" on early in the travel of L2 and R2. */
const TRIGGER_PRESSED = 0.1;

export interface ManualSource extends ControllerSource {
  id: "simulator";
  /** L2 and R2 go all the way down; use setTrigger for a partial press. */
  press: (button: ButtonId, down: boolean) => void;
  /**
   * Where the hand holds the stick, from -1 to 1. (0, 0) lets go of it: under
   * "stick-drift" it then rests at the offset, not at the center.
   */
  moveStick: (stick: StickId, x: number, y: number) => void;
  /** From 0 to 1. */
  setTrigger: (trigger: TriggerId, value: number) => void;
  setFault: (fault: SimulatedFault) => void;
  /** Becomes another controller, as if it had just been connected. */
  setModel: (model: SimulatedModel) => void;
  /** Tells when a hand uses it. Returns how to stop listening. */
  onHand: (listener: () => void) => () => void;
}

const isTrigger = (button: ButtonId): button is TriggerId =>
  button === "l2" || button === "r2";

export const createManualSource = (
  initialFault: SimulatedFault = "none"
): ManualSource => {
  let fault = initialFault;
  let info = simulatedInfo("dualshock4");
  // What the hands do. The fault only changes what is read from it.
  const hands = emptyFrame();
  /** Contacts that open and close again, counted in the frame after the press. */
  let pendingBounces: ButtonId[] = [];
  const listeners = new Set<() => void>();
  const used = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const setButton = (button: ButtonId, down: boolean) => {
    if (hands.buttons[button] === down) {
      return;
    }
    hands.buttons[button] = down;
    used();
    if (!down || isDead(button, fault)) {
      return;
    }
    hands.presses[button] += 1;
    if (bounces(button, fault)) {
      pendingBounces.push(button);
    }
  };

  const setTrigger = (trigger: TriggerId, value: number) => {
    hands.triggers[trigger] = clamp(value, 0, 1);
    setButton(trigger, hands.triggers[trigger] >= TRIGGER_PRESSED);
  };

  const read = (t: number, start: number) => {
    const buttons = { ...hands.buttons };
    if (isDead("ps", fault)) {
      buttons.ps = false;
    }
    const frame = {
      ...emptyFrame(),
      buttons,
      motion: simulatedMotion(t - start),
      presses: { ...hands.presses },
      sticks: {
        left: leftStickReading(hands.sticks.left, fault),
        right: { ...hands.sticks.right },
      },
      triggers: {
        l2: hands.triggers.l2,
        r2: r2Reading(hands.triggers.r2, fault),
      },
    };
    for (const button of pendingBounces) {
      hands.presses[button] += 1;
    }
    pendingBounces = [];
    return frame;
  };

  return {
    events: simulatedEvents(read, () => info),
    id: "simulator",
    moveStick: (stick, x, y) => {
      // A round gate: pushing into a corner still ends at the rim.
      const reach = Math.max(1, Math.hypot(x, y));
      const position: Vec2 = { x: x / reach, y: y / reach };
      hands.sticks[stick] = position;
      used();
    },
    onHand: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    press: (button, down) => {
      if (isTrigger(button)) {
        setTrigger(button, down ? 1 : 0);
      } else {
        setButton(button, down);
      }
    },
    setFault: (next) => {
      fault = next;
    },
    setModel: (model) => {
      info = simulatedInfo(model);
    },
    setTrigger,
  };
};
