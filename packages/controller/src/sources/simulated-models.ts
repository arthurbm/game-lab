/** The controllers the simulator can pretend to be, and what each one reads. */

import { BUTTONS, FULL_DUALSHOCK4, emptyFrame } from "../contract";
import type {
  Capabilities,
  ControllerFrame,
  ControllerInfo,
  ControllerModel,
} from "../contract";
import { SIMULATED_FAULTS } from "./faults";
import type { SimulatedFault } from "./faults";

export type SimulatedModel = Exclude<ControllerModel, "unknown">;

export const SIMULATED_MODELS = [
  "dualshock4",
  "dualsense",
  "xbox-one",
  "switch-pro",
  "joy-con",
] as const satisfies readonly SimulatedModel[];

const NO_TOUCHPAD: Capabilities = {
  ...FULL_DUALSHOCK4,
  buttons: BUTTONS.filter((button) => button !== "touchpad"),
  touchpad: false,
};
/** L2 and R2 are plain buttons on Nintendo's controllers. */
const NINTENDO: Capabilities = { ...NO_TOUCHPAD, analogTriggers: false };

/** Product names, the same in every language. */
const MODELS: Record<
  SimulatedModel,
  { name: string; capabilities: Capabilities }
> = {
  dualsense: { capabilities: FULL_DUALSHOCK4, name: "DualSense" },
  dualshock4: { capabilities: FULL_DUALSHOCK4, name: "DualShock 4" },
  "joy-con": { capabilities: NINTENDO, name: "Joy-Con" },
  "switch-pro": { capabilities: NINTENDO, name: "Switch Pro" },
  "xbox-one": {
    capabilities: { ...NO_TOUCHPAD, motion: false },
    name: "Xbox One",
  },
};

const infoOf = (model: SimulatedModel): ControllerInfo => ({
  battery: { charging: true, level: 0.75 },
  connection: "usb",
  firmwareVersion: null,
  hardwareVersion: null,
  model,
  source: "simulator",
  ...MODELS[model],
});

const INFOS = new Map(SIMULATED_MODELS.map((model) => [model, infoOf(model)]));

/** The same object on every call, so it can tell whether the model changed. */
export const simulatedInfo = (model: SimulatedModel): ControllerInfo =>
  INFOS.get(model) ?? infoOf(model);

/** The faults this controller can show: a plain button has no travel to lose. */
export const simulatedFaults = ({
  analogTriggers,
}: Pick<Capabilities, "analogTriggers">): SimulatedFault[] =>
  SIMULATED_FAULTS.filter(
    (fault) => analogTriggers || fault !== "sticky-trigger"
  );

/** Takes out of a frame what this controller does not have. */
export const limitFrame = (
  frame: ControllerFrame,
  { analogTriggers, buttons, motion, touchpad }: Capabilities
): ControllerFrame => {
  const blank = emptyFrame();
  const limited = { ...frame };
  if (!buttons.includes("touchpad")) {
    limited.buttons = { ...frame.buttons, touchpad: false };
    limited.presses = { ...frame.presses, touchpad: 0 };
  }
  if (!touchpad) {
    limited.touches = [];
  }
  if (!motion) {
    limited.motion = blank.motion;
  }
  if (!analogTriggers) {
    limited.triggers = {
      l2: Number(frame.buttons.l2),
      r2: Number(frame.buttons.r2),
    };
  }
  return limited;
};
