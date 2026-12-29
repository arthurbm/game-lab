/**
 * Finds the DualShock 4 in /proc and /sys.
 *
 * The /proc file also has the controller's address (lines U: and P:), and the
 * battery's name in /sys contains it. None of that leaves this module: not in a
 * return value, not in an error message.
 */

import { readFileSync, readdirSync } from "node:fs";

import { FULL_DUALSHOCK4 } from "../contract";
import type { ControllerInfo } from "../contract";

const VENDOR = "054c";
const PRODUCTS = new Set(["05c4", "09cc"]);
const BUS_BLUETOOTH = "0005";

const DEVICE_ID =
  /^I: Bus=(?<bus>\w+) Vendor=(?<vendor>\w+) Product=(?<product>\w+)/mu;
const NAME = /^N: Name="(?<name>.*)"$/mu;
const SYSFS = /^S: Sysfs=(?<path>.*)\/input\/input\d+$/mu;
const HANDLERS = /^H: Handlers=.*\b(?<event>event\d+)\b/mu;

export interface ControllerNodes {
  main: string;
  motion: string | null;
  touchpad: string | null;
  /** The HID device's folder in /sys, shared by the three nodes. */
  sysfs: string;
  name: string;
  connection: ControllerInfo["connection"];
}

export const parseInputDevices = (text: string): ControllerNodes[] => {
  const groups = new Map<string, Partial<ControllerNodes>>();

  for (const block of text.split(/\n\s*\n/u)) {
    const id = DEVICE_ID.exec(block)?.groups;
    if (id?.vendor !== VENDOR || !PRODUCTS.has(id.product)) {
      continue;
    }
    const name = NAME.exec(block)?.groups?.name;
    const path = SYSFS.exec(block)?.groups?.path;
    const event = HANDLERS.exec(block)?.groups?.event;
    if (!name || !path || !event) {
      continue;
    }

    const group = groups.get(path) ?? {};
    groups.set(path, group);
    const node = `/dev/input/${event}`;
    if (name.endsWith("Motion Sensors")) {
      group.motion = node;
    } else if (name.endsWith("Touchpad")) {
      group.touchpad = node;
    } else {
      group.main = node;
      group.name = name;
      group.sysfs = `/sys${path}`;
      group.connection = id.bus === BUS_BLUETOOTH ? "bluetooth" : "usb";
    }
  }

  return [...groups.values()].flatMap((group) =>
    group.main && group.name && group.sysfs && group.connection
      ? [
          {
            main: group.main,
            motion: group.motion ?? null,
            touchpad: group.touchpad ?? null,
            sysfs: group.sysfs,
            name: group.name,
            connection: group.connection,
          },
        ]
      : []
  );
};

export const findController = (): ControllerNodes | null => {
  const all = parseInputDevices(
    readFileSync("/proc/bus/input/devices", "utf-8")
  );
  return all[0] ?? null;
};

const readText = (path: string): string | null => {
  try {
    return readFileSync(path, "utf-8").trim();
  } catch {
    return null;
  }
};

/** "0x0000b408" becomes "0xb408". */
const shortHex = (text: string | null): string | null => {
  const value = text === null ? Number.NaN : Number.parseInt(text, 16);
  return Number.isNaN(value) ? null : `0x${value.toString(16)}`;
};

const readBattery = (sysfs: string): ControllerInfo["battery"] => {
  try {
    const folder = `${sysfs}/power_supply`;
    const [supply] = readdirSync(folder);
    const level = Number(
      readText(`${folder}/${supply}/capacity`) ?? Number.NaN
    );
    if (Number.isNaN(level)) {
      return null;
    }
    const status = readText(`${folder}/${supply}/status`);
    return { level: level / 100, charging: status === "Charging" };
  } catch {
    return null;
  }
};

export const readInfo = (nodes: ControllerNodes): ControllerInfo => ({
  model: "dualshock4",
  source: "linux",
  capabilities: FULL_DUALSHOCK4,
  name: nodes.name,
  hardwareVersion: shortHex(readText(`${nodes.sysfs}/hardware_version`)),
  firmwareVersion: shortHex(readText(`${nodes.sysfs}/firmware_version`)),
  connection: nodes.connection,
  battery: readBattery(nodes.sysfs),
});
