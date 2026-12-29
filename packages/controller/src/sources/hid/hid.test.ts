/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { crc32 } from "../../bits";
import { BUTTONS } from "../../contract";
import type { StreamEvent } from "../../contract";
import {
  NOMINAL_CALIBRATION,
  calibrateMotion,
  calibrationReports,
  parseCalibration,
  parseVersions,
  withoutReportId,
} from "./feature-report";
import { parseInputReport } from "./input-report";
import type { HidReading } from "./input-report";
import { hidFamily } from "./models";
import type { HidLink } from "./models";
import { HidReader } from "./reader";
import { rumbleReport } from "./rumble-report";

const DS4_USB: HidLink = {
  bluetooth: false,
  dongle: false,
  family: "dualshock4",
};
const DS4_BLUETOOTH: HidLink = { ...DS4_USB, bluetooth: true };
const DS4_DONGLE: HidLink = { ...DS4_USB, dongle: true };
const DUALSENSE_USB: HidLink = { ...DS4_USB, family: "dualsense" };
const DUALSENSE_BLUETOOTH: HidLink = { ...DUALSENSE_USB, bluetooth: true };

const view = (bytes: readonly number[]) =>
  new DataView(Uint8Array.from(bytes).buffer);
const zeros = (length: number) => Array.from({ length }, () => 0);
const words = (values: readonly number[]) => [
  ...new Uint8Array(Int16Array.from(values).buffer),
];
const pad = (bytes: readonly number[], length: number) => [
  ...bytes,
  ...zeros(length - bytes.length),
];

/** Left stick at the left edge and bottom, right stick centered. */
const STICKS = [0x00, 0xff, 0x80, 0x80];
/** Triangle, cross, up-right; L1, R3; PS and the touchpad click. */
const BUTTON_BYTES = [0xa1, 0x81, 0x03];
/** Gyro 16, -32, 48 and accel 0, 8192, -4096. */
const MOTION = words([16, -32, 48, 0, 8192, -4096]);
/** Contact 5 at x 0x123, y 0x045, and a lifted finger. */
const TOUCH = [0x05, 0x23, 0x51, 0x04, 0x80, 0, 0, 0];

const ds4Common = (status = 0x15, touchCount = 1) => [
  ...STICKS,
  ...BUTTON_BYTES,
  // L2 halfway, R2 all the way.
  0x80,
  0xff,
  // Sensor clock and temperature.
  ...zeros(3),
  ...MOTION,
  ...zeros(5),
  status,
  ...zeros(2),
  touchCount,
  // Clock of the touch reading.
  0x77,
  ...TOUCH,
];
const dualSenseCommon = (status = 0x18) => [
  ...STICKS,
  0x80,
  0xff,
  // Sequence number.
  0x42,
  ...BUTTON_BYTES,
  ...zeros(5),
  ...MOTION,
  ...zeros(5),
  ...TOUCH,
  ...zeros(12),
  status,
];

const read = (link: HidLink, reportId: number, bytes: number[]) => {
  const report = parseInputReport(link, reportId, view(bytes));
  if (!report || report === "no-controller") {
    throw new Error("expected a reading");
  }
  return report;
};
const heldIn = (report: HidReading) =>
  BUTTONS.filter((button) => report.buttons[button]);

const ds4Battery = (status: number) =>
  read(DS4_USB, 0x01, pad(ds4Common(status), 63)).battery;
const dualSenseBattery = (status: number) =>
  read(DUALSENSE_USB, 0x01, pad(dualSenseCommon(status), 63)).battery;

describe("input reports", () => {
  const cases: [string, HidLink, number, number[]][] = [
    ["DualShock 4 over USB", DS4_USB, 0x01, pad(ds4Common(), 63)],
    ["DualShock 4 adaptor", DS4_DONGLE, 0x01, pad(ds4Common(), 63)],
    [
      "DualShock 4 over Bluetooth",
      DS4_BLUETOOTH,
      0x11,
      pad([0xc0, 0x00, ...ds4Common()], 77),
    ],
    ["DualSense over USB", DUALSENSE_USB, 0x01, pad(dualSenseCommon(), 63)],
    [
      "DualSense over Bluetooth",
      DUALSENSE_BLUETOOTH,
      0x31,
      pad([0x01, ...dualSenseCommon()], 77),
    ],
  ];
  for (const [name, link, reportId, bytes] of cases) {
    test(name, () => {
      const report = read(link, reportId, bytes);
      expect(report.kind).toBe("full");
      expect(heldIn(report)).toEqual([
        "cross",
        "triangle",
        "dpadUp",
        "dpadRight",
        "l1",
        "r3",
        "ps",
        "touchpad",
      ]);
      expect(report.sticks).toEqual({
        left: { x: -1, y: 1 },
        right: { x: 0, y: 0 },
      });
      expect(report.triggers.l2).toBeCloseTo(0.502, 3);
      expect(report.triggers.r2).toBe(1);
      expect(report.motion).toEqual({
        accel: { x: 0, y: 8192, z: -4096 },
        gyro: { x: 16, y: -32, z: 48 },
      });
      expect(report.touches).toHaveLength(1);
      const [touch] = report.touches ?? [];
      const height = link.family === "dualshock4" ? 941 : 1079;
      expect(touch.id).toBe(5);
      expect(touch.x).toBeCloseTo(0x1_23 / 1919, 6);
      expect(touch.y).toBeCloseTo(0x0_45 / height, 6);
    });
  }

  test("the short Bluetooth report, even padded as Windows does", () => {
    const short = [...STICKS, ...BUTTON_BYTES, 0x80, 0xff];
    for (const link of [DS4_BLUETOOTH, DUALSENSE_BLUETOOTH]) {
      for (const bytes of [short, pad(short, 77)]) {
        const report = read(link, 0x01, bytes);
        expect(report).toMatchObject({
          battery: null,
          kind: "minimal",
          motion: null,
          touches: null,
        });
        expect(report.buttons.triangle).toBe(true);
        expect(report.triggers.r2).toBe(1);
      }
    }
  });

  test("the newest of several touch readings wins, and none keeps the old", () => {
    const later = [0x78, 0x06, 0, 0, 0, 0x80, 0, 0, 0];
    const two = pad([...ds4Common(0x15, 2), ...later], 63);
    expect(read(DS4_USB, 0x01, two).touches).toEqual([{ id: 6, x: 0, y: 0 }]);
    const none = pad(ds4Common(0x15, 0), 63);
    expect(read(DS4_USB, 0x01, none).touches).toBeNull();
  });

  test("battery", () => {
    expect(ds4Battery(0x05)).toEqual({ charging: false, level: 0.55 });
    expect(ds4Battery(0x15)).toEqual({ charging: true, level: 0.55 });
    expect(ds4Battery(0x1b)).toEqual({ charging: false, level: 1 });
    expect(ds4Battery(0x1f)).toBeNull();
    expect(dualSenseBattery(0x0a)).toEqual({ charging: false, level: 1 });
    expect(dualSenseBattery(0x18)).toEqual({ charging: true, level: 0.85 });
    expect(dualSenseBattery(0x2a)).toEqual({ charging: false, level: 1 });
    expect(dualSenseBattery(0xf0)).toBeNull();
  });

  test("the adaptor alone is not a controller", () => {
    const bytes = pad(ds4Common(), 63);
    bytes[30] = 0x04;
    expect(parseInputReport(DS4_DONGLE, 0x01, view(bytes))).toBe(
      "no-controller"
    );
    // The same bit means something else on the controller itself.
    expect(read(DS4_USB, 0x01, bytes).kind).toBe("full");
  });

  test("unknown and truncated reports are ignored", () => {
    expect(parseInputReport(DS4_USB, 0x02, view(zeros(63)))).toBeNull();
    expect(parseInputReport(DS4_USB, 0x01, view(zeros(4)))).toBeNull();
    expect(parseInputReport(DS4_BLUETOOTH, 0x11, view(zeros(20)))).toBeNull();
  });
});

describe("feature reports", () => {
  const bias = [0, 0, 0];
  const speed = [540, 540];
  const pairs = [8640, -8640, 8640, -8640, 8640, -8640];
  const plusFirst = [8640, 8640, 8640, -8640, -8640, -8640];
  const accel = [8100, -8284, 8192, -8192, 8192, -8192];
  const usb = words([...bias, ...pairs, ...speed, ...accel]);
  const bluetooth = words([...bias, ...plusFirst, ...speed, ...accel]);

  test("both calibration orders give the same scale", () => {
    const calibration = parseCalibration(view(usb));
    expect(calibration).toEqual(parseCalibration(view(bluetooth)));
    const { accel: g, gyro } = calibrateMotion(
      { accel: { x: 8100, y: 8192, z: 0 }, gyro: { x: 1600, y: 0, z: -16 } },
      calibration
    );
    expect(g).toEqual({ x: 1, y: 1, z: 0 });
    expect(gyro).toEqual({ x: 100, y: 0, z: -1 });
  });

  test("nonsense falls back to nominal", () => {
    expect(parseCalibration(view(zeros(36)))).toBe(NOMINAL_CALIBRATION);
    expect(parseCalibration(view(zeros(3)))).toBe(NOMINAL_CALIBRATION);
  });

  test("the report ID is removed only when it is there", () => {
    expect(withoutReportId(5, view([5, 9])).getUint8(0)).toBe(9);
    expect(withoutReportId(5, view([9, 5])).getUint8(0)).toBe(9);
  });

  test("versions", () => {
    const ds4 = zeros(48);
    ds4.splice(34, 2, 0x08, 0xb4);
    ds4.splice(40, 2, 0x07, 0xa0);
    expect(parseVersions("dualshock4", view(ds4))).toEqual({
      firmwareVersion: "0xa007",
      hardwareVersion: "0xb408",
    });
    const dualSense = zeros(63);
    dualSense.splice(23, 4, 0x16, 0x06, 0, 0);
    dualSense.splice(27, 4, 0x2a, 0, 0x10, 0x01);
    expect(parseVersions("dualsense", view(dualSense))).toEqual({
      firmwareVersion: "0x110002a",
      hardwareVersion: "0x616",
    });
  });

  test("never asks for a report that has the address", () => {
    const asked = [DS4_USB, DS4_BLUETOOTH, DUALSENSE_USB].flatMap((link) => [
      ...calibrationReports(link),
    ]);
    expect(asked).not.toContain(0x12);
    expect(asked).not.toContain(0x09);
  });
});

describe("rumble reports", () => {
  const strength = { strong: 1, weak: 0.5 };

  test("CRC-32 check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcb_f4_39_26);
  });

  test("USB: only the motors are marked as valid", () => {
    const ds4 = rumbleReport(DS4_USB, strength);
    expect(ds4.reportId).toBe(0x05);
    expect([...ds4.data]).toEqual(pad([0x01, 0, 0, 128, 255], 31));
    const dualSense = rumbleReport(DUALSENSE_USB, strength);
    expect(dualSense.reportId).toBe(0x02);
    expect([...dualSense.data]).toEqual(pad([0x03, 0, 128, 255], 47));
  });

  test("Bluetooth: signed, with the seed and the report ID", () => {
    for (const [link, id, start] of [
      [DS4_BLUETOOTH, 0x11, [0xc0, 0, 0x01, 0, 0, 128, 255]],
      [DUALSENSE_BLUETOOTH, 0x31, [0x10, 0x10, 0x03, 0, 128, 255]],
    ] as const) {
      const { reportId, data } = rumbleReport(link, strength, 17);
      expect(reportId).toBe(id);
      expect(data).toHaveLength(77);
      expect([...data.subarray(0, start.length)]).toEqual([...start]);
      const signature = new DataView(data.buffer).getUint32(73, true);
      expect(signature).toBe(crc32([0xa2, id, ...data.subarray(0, 73)]));
    }
  });
});

const start = (link: HidLink) => {
  const events: StreamEvent[] = [];
  const reader = new HidReader(link, "Wireless Controller", (event) =>
    events.push(event)
  );
  const frames = () =>
    events.flatMap((event) => (event.type === "frame" ? [event.frame] : []));
  const infos = () =>
    events.flatMap((event) => (event.type === "connected" ? [event.info] : []));
  return { events, frames, infos, reader };
};
const withButtons = (first: number) => {
  const bytes = pad(ds4Common(), 63);
  bytes.splice(4, 3, first, 0, 0);
  return view(bytes);
};

describe("reader", () => {
  test("counts taps shorter than a frame and keeps every arrival time", () => {
    const { reader, frames } = start(DS4_USB);
    // Cross held from before, then two taps, a reading every 4 ms.
    const crossDown = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0];
    for (const [index, down] of crossDown.entries()) {
      reader.receive(1, withButtons(down ? 0x28 : 0x08), index * 4);
    }
    reader.tick(100);
    expect(frames().at(-1)?.presses.cross).toBe(2);
    expect(frames().length).toBeLessThan(6);
    expect(frames().flatMap((frame) => frame.samples)).toEqual(
      crossDown.map((_, index) => index * 4)
    );
  });

  test("the full Bluetooth report adds what the short one lacks", () => {
    const { reader, infos } = start(DS4_BLUETOOTH);
    const short = view([...STICKS, 8, 0, 0, 0, 0]);
    reader.receive(0x01, short, 0);
    expect(infos().at(-1)?.capabilities).toMatchObject({
      motion: false,
      touchpad: false,
    });
    const full = view(pad([0xc0, 0, ...ds4Common()], 77));
    reader.receive(0x11, full, 4);
    reader.receive(0x01, short, 8);
    expect(infos()).toHaveLength(2);
    expect(infos().at(-1)).toMatchObject({
      capabilities: { motion: true, touchpad: true },
      connection: "bluetooth",
      source: "webhid",
    });
  });

  test("a controller leaving the adaptor is a disconnection", () => {
    const { reader, events } = start(DS4_DONGLE);
    const alone = pad(ds4Common(), 63);
    alone[30] = 0x04;
    reader.receive(1, view(alone), 0);
    reader.receive(1, view(alone), 4);
    expect(events).toEqual([{ reason: "not-found", type: "disconnected" }]);
    expect(reader.receive(1, view(pad(ds4Common(), 63)), 8)).toBe(true);
    reader.receive(1, view(alone), 12);
    expect(events.at(-1)).toEqual({
      reason: "unplugged",
      type: "disconnected",
    });
    expect(reader.receive(1, view(pad(ds4Common(), 63)), 16)).toBe(true);
    expect(events.at(-1)?.type).toBe("connected");
  });
});

test("only the supported controllers", () => {
  expect(hidFamily(0x05_4c, 0x09_cc)).toBe("dualshock4");
  expect(hidFamily(0x05_4c, 0x0d_f2)).toBe("dualsense");
  expect(hidFamily(0x05_4c, 0x02_68)).toBeNull();
  expect(hidFamily(0x04_5e, 0x09_cc)).toBeNull();
});
