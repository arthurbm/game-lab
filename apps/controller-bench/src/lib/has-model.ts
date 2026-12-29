import type { ControllerModel } from "@lab/controller/contract";

/** Models with a 3D drawing. Placeholder until the scene exports its own list. */
export const hasModel = (model: ControllerModel) => model === "dualshock4";
