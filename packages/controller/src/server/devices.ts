/**
 * Descoberta do DualShock 4 em /proc e /sys.
 *
 * O arquivo do /proc traz também o endereço do controle (linhas U: e P:) e o
 * nome da bateria no /sys o contém. Nada disso sai daqui: nem em retorno, nem
 * em mensagem de erro.
 */

import { readFileSync, readdirSync } from "node:fs";

import { FULL_DUALSHOCK4 } from "../contract";
import type { ControllerInfo } from "../contract";

const VENDOR = "054c";
const PRODUCTS = new Set(["05c4", "09cc"]);
const BUS_BLUETOOTH = "0005";

export interface ControllerNodes {
  main: string;
  motion: string | null;
  touchpad: string | null;
  /** Pasta do dispositivo HID em /sys, comum aos três nós. */
  sysfs: string;
  name: string;
  connection: ControllerInfo["connection"];
}

export const parseInputDevices = (text: string): ControllerNodes[] => {
  const groups = new Map<string, Partial<ControllerNodes>>();

  for (const block of text.split(/\n\s*\n/)) {
    const id = /^I: Bus=(\w+) Vendor=(\w+) Product=(\w+)/m.exec(block);
    if (id?.[2] !== VENDOR || !PRODUCTS.has(id[3])) {
      continue;
    }
    const name = /^N: Name="(.*)"$/m.exec(block)?.[1];
    const path = /^S: Sysfs=(.*)\/input\/input\d+$/m.exec(block)?.[1];
    const event = /^H: Handlers=.*\b(event\d+)\b/m.exec(block)?.[1];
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
      group.connection = id[1] === BUS_BLUETOOTH ? "bluetooth" : "usb";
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

/** "0x0000b408" vira "0xb408". */
const shortHex = (text: string | null): string | null => {
  const value = text === null ? Number.NaN : Number.parseInt(text, 16);
  return Number.isNaN(value) ? null : `0x${value.toString(16)}`;
};

const readBattery = (sysfs: string): ControllerInfo["battery"] => {
  try {
    const folder = `${sysfs}/power_supply`;
    const supply = readdirSync(folder)[0];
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
