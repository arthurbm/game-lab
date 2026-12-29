/** Output reports that move the motors and touch nothing else, not even the light. */

import { crc32 } from "../../bits";
import { clamp } from "../../units";
import type { RumbleStrength } from "../source";
import { BLUETOOTH_REPORTS } from "./input-report";
import type { HidLink } from "./models";

export interface OutputReport {
  reportId: number;
  /** Without the report ID, as WebHID wants it. */
  data: Uint8Array<ArrayBuffer>;
}

/** Bluetooth reports are signed as if this byte came before them. */
const OUTPUT_SEED = 0xa2;
const BLUETOOTH_LENGTH = 77;

const toByte = (strength: number) => Math.round(clamp(strength, 0, 1) * 255);

const sign = (reportId: number, data: Uint8Array<ArrayBuffer>) => {
  const end = data.length - 4;
  const signed = [OUTPUT_SEED, reportId, ...data.subarray(0, end)];
  new DataView(data.buffer).setUint32(end, crc32(signed), true);
};

const dualShock4 = (
  bluetooth: boolean,
  strong: number,
  weak: number
): OutputReport => {
  const data = new Uint8Array(bluetooth ? BLUETOOTH_LENGTH : 31);
  const at = bluetooth ? 2 : 0;
  if (bluetooth) {
    // This is an HID report and carries a CRC.
    data[0] = 0xc0;
  }
  // Only the motor values are valid. The controller keeps its light as it is.
  data[at] = 0x01;
  data[at + 3] = weak;
  data[at + 4] = strong;
  const reportId = bluetooth ? BLUETOOTH_REPORTS.dualshock4.id : 0x05;
  return { data, reportId };
};

const dualSense = (
  bluetooth: boolean,
  strong: number,
  weak: number,
  sequence: number
): OutputReport => {
  const data = new Uint8Array(bluetooth ? BLUETOOTH_LENGTH : 47);
  const at = bluetooth ? 2 : 0;
  if (bluetooth) {
    data[0] = (sequence % 16) * 16;
    data[1] = 0x10;
  }
  // Compatible vibration, with the haptics handed over to it.
  data[at] = 0x03;
  data[at + 2] = weak;
  data[at + 3] = strong;
  const reportId = bluetooth ? BLUETOOTH_REPORTS.dualsense.id : 0x02;
  return { data, reportId };
};

/** `sequence` only matters to a DualSense over Bluetooth: count up each time. */
export const rumbleReport = (
  { family, bluetooth }: Pick<HidLink, "bluetooth" | "family">,
  { strong, weak }: RumbleStrength,
  sequence = 0
): OutputReport => {
  const report =
    family === "dualshock4"
      ? dualShock4(bluetooth, toByte(strong), toByte(weak))
      : dualSense(bluetooth, toByte(strong), toByte(weak), sequence);
  if (bluetooth) {
    sign(report.reportId, report.data);
  }
  return report;
};
