/**
 * Fixed colors, not theme variables: the print is an object, the same on every
 * page, in every exported file and on paper.
 */

import type { ControllerModel } from "@lab/controller/contract";

export const PAPER = "#f4f8f5";
/** Drafting ink, for every measurement. */
export const INK = "#122955";

/** The second ink, one per model, like the denominations of a banknote. */
export const TINTS: Record<ControllerModel, string> = {
  dualsense: "#6f35a2",
  dualshock4: "#d84a00",
  "joy-con": "#007277",
  "switch-pro": "#a71f43",
  unknown: "#836412",
  "xbox-one": "#106c3e",
};
