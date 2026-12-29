/**
 * Feature reports: sensor calibration and versions. Pure.
 *
 * Only the reports named here are ever read. Two others, 0x12 on the
 * DualShock 4 and 0x09 on the DualSense, return the controller's Bluetooth
 * address, so nothing asks for them.
 */

import type { ControllerFrame, ControllerInfo, Vec3 } from "../../contract";
import type { HidFamily, HidLink } from "./models";

/**
 * In order of preference. Reading any of them over Bluetooth also switches the
 * controller to its full input report.
 */
export const calibrationReports = ({
  family,
  bluetooth,
}: Pick<HidLink, "bluetooth" | "family">): readonly number[] => {
  if (family === "dualsense") {
    return [0x05];
  }
  return bluetooth ? [0x05, 0x02] : [0x02];
};

const CALIBRATION_LENGTH = 34;

export const VERSION_REPORTS: Record<HidFamily, number> = {
  dualsense: 0x20,
  dualshock4: 0xa3,
};

/** Chrome puts the report ID first. Returns the view without it. */
export const withoutReportId = (reportId: number, data: DataView): DataView =>
  data.byteLength > 0 && data.getUint8(0) === reportId
    ? new DataView(data.buffer, data.byteOffset + 1, data.byteLength - 1)
    : data;

interface AxisCalibration {
  bias: number;
  scale: number;
}
export interface Calibration {
  accel: Record<keyof Vec3, AxisCalibration>;
  gyro: Record<keyof Vec3, AxisCalibration>;
}

const same = (scale: number): Record<keyof Vec3, AxisCalibration> => ({
  x: { bias: 0, scale },
  y: { bias: 0, scale },
  z: { bias: 0, scale },
});
/** Nominal: 8192 units per g and 16 units per degree per second. */
export const NOMINAL_CALIBRATION: Calibration = {
  accel: same(1 / 8192),
  gyro: same(1 / 16),
};

/**
 * Same arithmetic as the Linux driver, so motion matches the evdev reader.
 * Falls back to nominal values when the report is short or makes no sense, as
 * on some third-party controllers.
 */
export const parseCalibration = (data: DataView): Calibration => {
  if (data.byteLength < CALIBRATION_LENGTH) {
    return NOMINAL_CALIBRATION;
  }
  const word = (index: number) => data.getInt16(index * 2, true);

  const biases = [word(0), word(1), word(2)];
  // USB pairs each axis' plus and minus. The DualShock 4 over Bluetooth sends
  // the three plus values first. A plus and a minus have opposite signs.
  const paired = word(3) > 0 !== word(4) > 0;
  const plus = paired ? [3, 5, 7] : [3, 4, 5];
  const minus = paired ? [4, 6, 8] : [6, 7, 8];
  const speed = word(9) + word(10);
  const gyro = biases.map((bias, axis) => ({
    bias: 0,
    scale:
      speed /
      (Math.abs(word(plus[axis]) - bias) + Math.abs(word(minus[axis]) - bias)),
  }));
  const accel = [11, 13, 15].map((at) => {
    const range = word(at) - word(at + 1);
    return { bias: word(at) - range / 2, scale: 2 / range };
  });

  const usable = [...gyro, ...accel].every(
    ({ scale }) => Number.isFinite(scale) && scale > 0
  );
  return usable
    ? {
        accel: { x: accel[0], y: accel[1], z: accel[2] },
        gyro: { x: gyro[0], y: gyro[1], z: gyro[2] },
      }
    : NOMINAL_CALIBRATION;
};

const calibrateVec = (
  raw: Vec3,
  calibration: Record<keyof Vec3, AxisCalibration>
): Vec3 => ({
  x: (raw.x - calibration.x.bias) * calibration.x.scale,
  y: (raw.y - calibration.y.bias) * calibration.y.scale,
  z: (raw.z - calibration.z.bias) * calibration.z.scale,
});

/** Raw sensor values to g and degrees per second. */
export const calibrateMotion = (
  raw: ControllerFrame["motion"],
  calibration: Calibration
): ControllerFrame["motion"] => ({
  accel: calibrateVec(raw.accel, calibration.accel),
  gyro: calibrateVec(raw.gyro, calibration.gyro),
});

const hex = (value: number) => `0x${value.toString(16)}`;

export type Versions = Pick<
  ControllerInfo,
  "firmwareVersion" | "hardwareVersion"
>;
export const NO_VERSIONS: Versions = {
  firmwareVersion: null,
  hardwareVersion: null,
};

/** Takes only the two version numbers out of the report. */
export const parseVersions = (family: HidFamily, data: DataView): Versions => {
  if (family === "dualshock4") {
    return data.byteLength < 42
      ? NO_VERSIONS
      : {
          firmwareVersion: hex(data.getUint16(40, true)),
          hardwareVersion: hex(data.getUint16(34, true)),
        };
  }
  return data.byteLength < 31
    ? NO_VERSIONS
    : {
        firmwareVersion: hex(data.getUint32(27, true)),
        hardwareVersion: hex(data.getUint32(23, true)),
      };
};
