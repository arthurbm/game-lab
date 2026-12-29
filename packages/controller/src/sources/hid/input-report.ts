/**
 * DualShock 4 and DualSense input reports. Pure.
 *
 * Layouts follow the Linux driver, drivers/hid/hid-playstation.c. Offsets here
 * count from the first byte after the report ID, as WebHID delivers the data.
 *
 * Over Bluetooth both controllers start with a short report 0x01 that has only
 * buttons, sticks and triggers. Reading their calibration feature report makes
 * them switch to the full one: 0x11 on the DualShock 4, 0x31 on the DualSense.
 */

import { isBitSet, bitField } from "../../bits";
import { emptyFrame } from "../../contract";
import type {
  ButtonId,
  ControllerFrame,
  ControllerInfo,
  Touch,
} from "../../contract";
import { stickValue } from "../../units";
import type { HidFamily, HidLink } from "./models";

export interface HidReading extends Pick<
  ControllerFrame,
  "buttons" | "sticks" | "triggers"
> {
  /** "minimal" is the short Bluetooth report: no touchpad, motion or battery. */
  kind: "full" | "minimal";
  /** null when this report says nothing new about the touchpad. */
  touches: Touch[] | null;
  /** Raw sensor values. See calibration.ts. */
  motion: ControllerFrame["motion"] | null;
  battery: ControllerInfo["battery"];
}

/** The wireless adaptor keeps reporting with no controller connected to it. */
export type HidReport = HidReading | "no-controller";

/** Where each part of a full report is, from the start of its common block. */
interface Layout {
  triggers: number;
  buttons: number;
  gyro: number;
  accel: number;
  status: number;
  length: number;
  touchHeight: number;
}

const LAYOUTS: Record<HidFamily, Layout> = {
  dualsense: {
    accel: 21,
    buttons: 7,
    gyro: 15,
    length: 53,
    status: 52,
    touchHeight: 1079,
    triggers: 4,
  },
  dualshock4: {
    accel: 18,
    buttons: 4,
    gyro: 12,
    length: 42,
    status: 29,
    touchHeight: 941,
    triggers: 7,
  },
};
const TOUCH_WIDTH = 1919;

const USB_REPORT = 0x01;
const USB_LENGTH = 63;
/** The full Bluetooth report, and how many bytes come before the common block. */
export const BLUETOOTH_REPORTS: Record<
  HidFamily,
  { id: number; header: number }
> = {
  dualsense: { header: 1, id: 0x31 },
  dualshock4: { header: 2, id: 0x11 },
};
const MINIMAL_LENGTH = 9;

/** The directional pad is one number, clockwise from up. 8 means released. */
const DPAD: readonly (readonly ButtonId[])[] = [
  ["dpadUp"],
  ["dpadUp", "dpadRight"],
  ["dpadRight"],
  ["dpadDown", "dpadRight"],
  ["dpadDown"],
  ["dpadDown", "dpadLeft"],
  ["dpadLeft"],
  ["dpadUp", "dpadLeft"],
];
/** Button at each bit of the three bytes. The lowest four are the directional pad. */
const BUTTON_BITS: readonly (readonly (ButtonId | null)[])[] = [
  [null, null, null, null, "square", "cross", "circle", "triangle"],
  ["l1", "r1", "l2", "r2", "share", "options", "l3", "r3"],
  ["ps", "touchpad"],
];

const readButtons = (data: DataView, at: number) => {
  const { buttons } = emptyFrame();
  for (const button of DPAD[bitField(data.getUint8(at), 0, 4)] ?? []) {
    buttons[button] = true;
  }
  for (const [byte, bits] of BUTTON_BITS.entries()) {
    const value = data.getUint8(at + byte);
    for (const [bit, button] of bits.entries()) {
      if (button) {
        buttons[button] = isBitSet(value, bit);
      }
    }
  }
  return buttons;
};

const readControls = (
  data: DataView,
  at: number,
  buttonsAt: number,
  triggersAt: number
): Pick<HidReading, "buttons" | "sticks" | "triggers"> => {
  const stick = (offset: number) => ({
    x: stickValue(data.getUint8(at + offset)),
    y: stickValue(data.getUint8(at + offset + 1)),
  });
  return {
    buttons: readButtons(data, at + buttonsAt),
    sticks: { left: stick(0), right: stick(2) },
    triggers: {
      l2: data.getUint8(at + triggersAt) / 255,
      r2: data.getUint8(at + triggersAt + 1) / 255,
    },
  };
};

/** Two fingers of four bytes: 7-bit contact number, then x and y in 12 bits. */
const readTouches = (data: DataView, at: number, height: number): Touch[] => {
  const touches: Touch[] = [];
  for (const start of [at, at + 4]) {
    const contact = data.getUint8(start);
    if (isBitSet(contact, 7)) {
      continue;
    }
    const middle = data.getUint8(start + 2);
    const x = data.getUint8(start + 1) + bitField(middle, 0, 4) * 256;
    const y = bitField(middle, 4, 4) + data.getUint8(start + 3) * 16;
    touches.push({
      id: contact,
      x: Math.min(1, x / TOUCH_WIDTH),
      y: Math.min(1, y / height),
    });
  }
  return touches;
};

/**
 * The DualShock 4 packs several touch readings into one report. The last one is
 * the newest. Zero readings means nothing changed.
 */
const readDualShock4Touches = (
  data: DataView,
  at: number,
  height: number
): Touch[] | null => {
  const count = data.getUint8(at + 32);
  const start = at + 33 + (count - 1) * 9 + 1;
  return count === 0 || start + 8 > data.byteLength
    ? null
    : readTouches(data, start, height);
};

const readDualShock4Battery = (status: number): HidReading["battery"] => {
  const level = bitField(status, 0, 4);
  if (!isBitSet(status, 4)) {
    return { charging: false, level: Math.min(1, (level * 10 + 5) / 100) };
  }
  // Above 11 the charger reports a voltage, temperature or charging error.
  if (level > 11) {
    return null;
  }
  return {
    charging: level <= 10,
    level: level < 10 ? (level * 10 + 5) / 100 : 1,
  };
};

const readDualSenseBattery = (status: number): HidReading["battery"] => {
  const level = Math.min(1, (bitField(status, 0, 4) * 10 + 5) / 100);
  switch (bitField(status, 4, 4)) {
    case 0: {
      return { charging: false, level };
    }
    case 1: {
      return { charging: true, level };
    }
    case 2: {
      return { charging: false, level: 1 };
    }
    default: {
      return null;
    }
  }
};

const readFull = (
  { family, dongle }: HidLink,
  data: DataView,
  at: number
): HidReport | null => {
  const layout = LAYOUTS[family];
  if (data.byteLength < at + layout.length) {
    return null;
  }
  const isDualShock4 = family === "dualshock4";
  const status = data.getUint8(at + layout.status);
  if (dongle && isBitSet(data.getUint8(at + layout.status + 1), 2)) {
    return "no-controller";
  }
  const vector = (offset: number) => ({
    x: data.getInt16(at + offset, true),
    y: data.getInt16(at + offset + 2, true),
    z: data.getInt16(at + offset + 4, true),
  });
  return {
    ...readControls(data, at, layout.buttons, layout.triggers),
    battery: isDualShock4
      ? readDualShock4Battery(status)
      : readDualSenseBattery(status),
    kind: "full",
    motion: { accel: vector(layout.accel), gyro: vector(layout.gyro) },
    touches: isDualShock4
      ? readDualShock4Touches(data, at, layout.touchHeight)
      : readTouches(data, at + 32, layout.touchHeight),
  };
};

/**
 * null for a report we do not know. `link.bluetooth` tells the two reports 0x01
 * apart: Windows may pad the short one to the length of the long one.
 */
export const parseInputReport = (
  link: HidLink,
  reportId: number,
  data: DataView
): HidReport | null => {
  const full = BLUETOOTH_REPORTS[link.family];
  if (reportId === full.id) {
    return readFull(link, data, full.header);
  }
  if (reportId !== USB_REPORT) {
    return null;
  }
  if (!link.bluetooth && data.byteLength >= USB_LENGTH) {
    return readFull(link, data, 0);
  }
  if (data.byteLength < MINIMAL_LENGTH) {
    return null;
  }
  return {
    // Same order on both controllers, unlike their full reports.
    ...readControls(data, 0, 4, 7),
    battery: null,
    kind: "minimal",
    motion: null,
    touches: null,
  };
};
