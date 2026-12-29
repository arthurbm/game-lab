import type { ControllerModel } from "../../contract";

export type HidFamily = Extract<ControllerModel, "dualshock4" | "dualsense">;

export const SONY_VENDOR = 0x05_4c;

const FAMILIES: ReadonlyMap<number, HidFamily> = new Map([
  // DualShock 4, first and second generation.
  [0x05_c4, "dualshock4"],
  [0x09_cc, "dualshock4"],
  // Sony's USB wireless adaptor for the DualShock 4.
  [0x0b_a0, "dualshock4"],
  // DualSense and DualSense Edge.
  [0x0c_e6, "dualsense"],
  [0x0d_f2, "dualsense"],
]);

export const DONGLE_PRODUCT = 0x0b_a0;

/** Which controller this is and how it reaches the computer. */
export interface HidLink {
  family: HidFamily;
  bluetooth: boolean;
  /** Through the wireless adaptor, which is a USB device of its own. */
  dongle: boolean;
}

export const HID_FILTERS = [...FAMILIES.keys()].map((productId) => ({
  productId,
  vendorId: SONY_VENDOR,
}));

export const hidFamily = (
  vendorId: number,
  productId: number
): HidFamily | null =>
  vendorId === SONY_VENDOR ? (FAMILIES.get(productId) ?? null) : null;
