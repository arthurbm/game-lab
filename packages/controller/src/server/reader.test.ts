/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { BUTTONS } from "../contract";
import { parseInputDevices } from "./devices";
import {
  ABS_HAT0X,
  ABS_MT_POSITION_X,
  ABS_MT_POSITION_Y,
  ABS_MT_SLOT,
  ABS_MT_TRACKING_ID,
  ABS_RX,
  ABS_X,
  ABS_Y,
  ABS_Z,
  ControllerState,
  EVENT_BYTES,
  EVIOCGABS,
  EVIOCGKEY,
  EVIOCGRAB,
  EV_KEY,
  isKeyDown,
  parseEvents,
} from "./evdev-protocol";
import { FRAME_INTERVAL_MS, FramePacer, HEARTBEAT_MS } from "./frame-pacer";
import { isLocalRequest } from "./local-request";
import { simulatedFrame } from "./simulator";

const device = (
  handlers: string,
  suffix = "",
  { product = "09cc", bus = "0003" } = {}
) => `I: Bus=${bus} Vendor=054c Product=${product} Version=8111
N: Name="Wireless Controller${suffix}"
P: Phys=aa:bb:cc:dd:ee:ff
S: Sysfs=/devices/usb1/0003:054C:09CC.0002/input/input21
U: Uniq=11:22:33:44:55:66
H: Handlers=${handlers} 
B: PROP=0`;

describe("descoberta", () => {
  test("agrupa os três nós pelo dispositivo, sem o endereço", () => {
    const [found, ...others] = parseInputDevices(
      [
        'I: Bus=0003 Vendor=1234 Product=5678 Version=0001\nN: Name="Outro"',
        device("event17 js0"),
        device("event18", " Motion Sensors"),
        device("mouse2 event19", " Touchpad"),
      ].join("\n\n")
    );
    expect(others).toEqual([]);
    expect(found).toEqual({
      main: "/dev/input/event17",
      motion: "/dev/input/event18",
      touchpad: "/dev/input/event19",
      sysfs: "/sys/devices/usb1/0003:054C:09CC.0002",
      name: "Wireless Controller",
      connection: "usb",
    });
    expect(JSON.stringify(found)).not.toMatch(/11:22|aa:bb/);
  });

  test("aceita o modelo antigo por Bluetooth e ignora outros da Sony", () => {
    const options = { product: "05c4", bus: "0005" };
    expect(parseInputDevices(device("event3", "", options))[0].connection).toBe(
      "bluetooth"
    );
    expect(
      parseInputDevices(device("event3", "", { product: "0ce6" }))
    ).toEqual([]);
  });

  test("nó principal ausente não conta como controle", () => {
    expect(parseInputDevices(device("event19", " Touchpad"))).toEqual([]);
  });
});

describe("protocolo", () => {
  test("números de ioctl iguais aos do kernel", () => {
    expect(EVIOCGKEY).toBe(0x80_60_45_18);
    expect(EVIOCGABS(ABS_X)).toBe(0x80_18_45_40);
    expect(EVIOCGRAB).toBe(0x40_04_45_90);
  });

  test("decodifica struct input_event", () => {
    const buffer = Buffer.alloc(EVENT_BYTES * 2);
    buffer.writeBigInt64LE(12n, 0);
    buffer.writeBigInt64LE(345_000n, 8);
    buffer.writeUInt16LE(EV_KEY, 16);
    buffer.writeUInt16LE(0x1_3c, 18);
    buffer.writeInt32LE(-1, 20);
    expect([...parseEvents(buffer, EVENT_BYTES)]).toEqual([
      { t: 12_345, type: EV_KEY, code: 0x1_3c, value: -1 },
    ]);
  });

  test("lê o mapa de bits das teclas", () => {
    const bits = new Uint8Array(96);
    bits[0x1_3c >> 3] = 1 << (0x1_3c & 7);
    expect(isKeyDown(bits, 0x1_3c)).toBe(true);
    expect(isKeyDown(bits, 0x1_3b)).toBe(false);
  });

  test("conta descidas, menos a de um botão já pressionado na abertura", () => {
    const state = new ControllerState();
    state.mainKey(0x1_3c, true, false);
    expect(state.snapshot(0)).toMatchObject({
      buttons: { ps: true },
      presses: { ps: 0 },
    });
    state.mainKey(0x1_3c, false);
    state.mainKey(0x1_3c, true);
    state.mainKey(0x1_3c, true);
    expect(state.snapshot(0).presses.ps).toBe(1);
  });

  test("direcional vira quatro botões", () => {
    const state = new ControllerState();
    state.mainAxis(ABS_HAT0X, -1);
    state.mainAxis(ABS_HAT0X, 1);
    state.mainAxis(ABS_HAT0X, 0);
    const { buttons, presses } = state.snapshot(0);
    expect(buttons.dpadLeft || buttons.dpadRight).toBe(false);
    expect([presses.dpadLeft, presses.dpadRight]).toEqual([1, 1]);
  });

  test("escalas de analógico, gatilho e movimento", () => {
    const state = new ControllerState();
    state.setMotionResolution(ABS_Y, 8192);
    state.setMotionResolution(ABS_RX, 1024);
    state.mainAxis(ABS_X, 0);
    state.mainAxis(ABS_Y, 255);
    state.mainAxis(ABS_RX, 128);
    state.mainAxis(ABS_Z, 255);
    state.motionAxis(ABS_Y, 8192);
    state.motionAxis(ABS_RX, 2048);
    const frame = state.snapshot(0);
    expect(frame.sticks).toEqual({
      left: { x: -1, y: 1 },
      right: { x: 0, y: 0 },
    });
    expect(frame.triggers.l2).toBe(1);
    expect(frame.motion.accel.y).toBe(1);
    expect(frame.motion.gyro.x).toBe(2);
  });

  test("dois dedos no touchpad, e um sai", () => {
    const state = new ControllerState();
    state.touchAxis(ABS_MT_TRACKING_ID, 7);
    state.touchAxis(ABS_MT_POSITION_X, 1919);
    state.touchAxis(ABS_MT_POSITION_Y, 0);
    state.touchAxis(ABS_MT_SLOT, 1);
    state.touchAxis(ABS_MT_TRACKING_ID, 8);
    expect(state.snapshot(0).touches).toEqual([
      { id: 7, x: 1, y: 0 },
      { id: 8, x: 0, y: 0 },
    ]);
    state.touchAxis(ABS_MT_SLOT, 0);
    state.touchAxis(ABS_MT_TRACKING_ID, -1);
    expect(state.snapshot(0).touches.map((touch) => touch.id)).toEqual([8]);
  });
});

describe("cadência", () => {
  test("mudanças a 1000 Hz saem a no máximo 60 por segundo", () => {
    const sent: number[] = [];
    const pacer = new FramePacer((t) => sent.push(t));
    for (let t = 1; t <= 1000; t += 1) {
      pacer.beforeEvent(t);
      pacer.changed(t);
    }
    expect(sent.length).toBeGreaterThan(50);
    expect(sent.length).toBeLessThanOrEqual(61);
  });

  test("um lote atrasado mantém o instante de cada evento", () => {
    const sent: number[] = [];
    const pacer = new FramePacer((t) => sent.push(t));
    for (const t of [1000, 1005, 1200, 1500]) {
      pacer.beforeEvent(t);
      pacer.changed(t);
    }
    expect(sent).toEqual([1000, 1000 + FRAME_INTERVAL_MS, 1200, 1500]);
  });

  test("sem mudança, só o batimento", () => {
    const sent: number[] = [];
    const pacer = new FramePacer((t) => sent.push(t));
    pacer.changed(0);
    for (let t = 0; t <= 1000; t += 5) {
      pacer.tick(t);
    }
    expect(sent.length).toBe(1 + 1000 / HEARTBEAT_MS);
  });
});

describe("simulador", () => {
  const run = (mode: "1" | "ps-morto") =>
    Array.from({ length: 700 }, (_, i) => simulatedFrame(i * 16, mode));

  test("usa todas as entradas", () => {
    const frames = run("1");
    for (const button of BUTTONS) {
      expect(frames.some((frame) => frame.buttons[button])).toBe(true);
    }
    expect(frames.some((frame) => frame.touches.length === 2)).toBe(true);
    expect(Math.max(...frames.map((frame) => frame.triggers.r2))).toBe(1);
  });

  test("ps-morto nunca dispara o Botão PS", () => {
    const frames = run("ps-morto");
    expect(frames.some((f) => f.buttons.ps || f.presses.ps > 0)).toBe(false);
    expect(frames.some((f) => f.buttons.options)).toBe(true);
  });

  test("a contagem acompanha as descidas", () => {
    let downs = 0;
    let previous = false;
    for (const frame of run("1")) {
      if (frame.buttons.cross && !previous) {
        downs += 1;
      }
      previous = frame.buttons.cross;
      expect(frame.presses.cross).toBe(downs);
    }
  });
});

test("só atende a própria máquina", () => {
  const from = (headers: Record<string, string>) =>
    isLocalRequest(new Request("http://localhost/", { headers }));
  expect(from({ host: "localhost:3000" })).toBe(true);
  expect(from({ host: "127.0.0.1" })).toBe(true);
  expect(from({ host: "192.168.0.10:3000" })).toBe(false);
  expect(from({ host: "localhost.evil.com" })).toBe(false);
  expect(from({ host: "localhost@evil.com" })).toBe(false);
  expect(from({})).toBe(false);
  expect(from({ host: "localhost:3000", "sec-fetch-site": "cross-site" })).toBe(
    false
  );
});
