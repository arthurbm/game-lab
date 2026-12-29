/**
 * Protocolo evdev, sem I/O: números de ioctl, códigos de evento e o estado
 * acumulado do controle. Códigos conferidos em hid-playstation.c (Linux 6.8)
 * e em linux/input-event-codes.h.
 */

import { BUTTONS, emptyFrame } from "../contract";
import type { ButtonId, ControllerFrame, StickId, Vec3 } from "../contract";

export const EV_SYN = 0x00;
export const EV_KEY = 0x01;
export const EV_ABS = 0x03;
export const SYN_REPORT = 0;
export const SYN_DROPPED = 3;

export const ABS_X = 0x00;
export const ABS_Y = 0x01;
export const ABS_Z = 0x02;
export const ABS_RX = 0x03;
export const ABS_RY = 0x04;
export const ABS_RZ = 0x05;
export const ABS_HAT0X = 0x10;
export const ABS_HAT0Y = 0x11;
export const ABS_MT_SLOT = 0x2f;
export const ABS_MT_POSITION_X = 0x35;
export const ABS_MT_POSITION_Y = 0x36;
export const ABS_MT_TRACKING_ID = 0x39;

export const BTN_LEFT = 0x1_10;

/** Botões do nó principal. O kernel nomeia as faces por posição, não por letra. */
export const MAIN_KEYS: ReadonlyMap<number, ButtonId> = new Map([
  [0x1_30, "cross"], // BTN_SOUTH
  [0x1_31, "circle"], // BTN_EAST
  [0x1_33, "triangle"], // BTN_NORTH
  [0x1_34, "square"], // BTN_WEST
  [0x1_36, "l1"], // BTN_TL
  [0x1_37, "r1"], // BTN_TR
  [0x1_38, "l2"], // BTN_TL2
  [0x1_39, "r2"], // BTN_TR2
  [0x1_3a, "share"], // BTN_SELECT
  [0x1_3b, "options"], // BTN_START
  [0x1_3c, "ps"], // BTN_MODE
  [0x1_3d, "l3"], // BTN_THUMBL
  [0x1_3e, "r3"], // BTN_THUMBR
]);

/** Todos os eixos do nó principal, para a leitura do estado inicial. */
export const MAIN_AXES = [
  ABS_X,
  ABS_Y,
  ABS_Z,
  ABS_RX,
  ABS_RY,
  ABS_RZ,
  ABS_HAT0X,
  ABS_HAT0Y,
];
export const MOTION_AXES = [ABS_X, ABS_Y, ABS_Z, ABS_RX, ABS_RY, ABS_RZ];

const READ = 2;
const WRITE = 1;
/** Macro _IOC do kernel para x86-64 e arm64, com tipo 'E' (evdev). */
const ioc = (direction: number, number: number, size: number) =>
  direction * 2 ** 30 + size * 2 ** 16 + 0x45 * 2 ** 8 + number;

export const KEY_BYTES = 96; // KEY_CNT (0x300) / 8
export const ABSINFO_BYTES = 24; // struct input_absinfo: 6 × int32
export const EVIOCGKEY = ioc(READ, 0x18, KEY_BYTES);
export const EVIOCGABS = (axis: number) =>
  ioc(READ, 0x40 + axis, ABSINFO_BYTES);
export const EVIOCGMTSLOTS = (bytes: number) => ioc(READ, 0x0a, bytes);
export const EVIOCGRAB = ioc(WRITE, 0x90, 4);
export const EVIOCSCLOCKID = ioc(WRITE, 0xa0, 4);

/** struct input_event em 64 bits: timeval (16) + type (2) + code (2) + value (4). */
export const EVENT_BYTES = 24;

export interface RawEvent {
  /** Instante do evento no relógio do nó, em ms. */
  t: number;
  type: number;
  code: number;
  value: number;
}

export function* parseEvents(
  buffer: Buffer,
  length: number
): Generator<RawEvent> {
  for (let at = 0; at + EVENT_BYTES <= length; at += EVENT_BYTES) {
    yield {
      t:
        Number(buffer.readBigInt64LE(at)) * 1000 +
        Number(buffer.readBigInt64LE(at + 8)) / 1000,
      type: buffer.readUInt16LE(at + 16),
      code: buffer.readUInt16LE(at + 18),
      value: buffer.readInt32LE(at + 20),
    };
  }
}

export const isKeyDown = (bits: Uint8Array, code: number) =>
  ((bits[code >> 3] ?? 0) & (1 << (code & 7))) !== 0;

/** 0..255 com centro em 128, para -1..1. */
const stickValue = (raw: number) => (raw - 128) / (raw < 128 ? 128 : 127);
const round = (value: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};
const roundVec = (v: Vec3, digits: number): Vec3 => ({
  x: round(v.x, digits),
  y: round(v.y, digits),
  z: round(v.z, digits),
});

interface Slot {
  trackingId: number;
  x: number;
  y: number;
}

const SLOT_COUNT = 2;

/** Estado do controle, atualizado evento a evento. */
export class ControllerState {
  private readonly current = emptyFrame();
  private readonly slots: Slot[] = Array.from({ length: SLOT_COUNT }, () => ({
    trackingId: -1,
    x: 0,
    y: 0,
  }));
  private slot = 0;
  private touchSize = { width: 1919, height: 941 };
  private resolution = new Map<number, number>();

  setTouchSize(width: number, height: number) {
    if (width > 0 && height > 0) {
      this.touchSize = { width, height };
    }
  }

  /** Unidades por g (accel) ou por grau/s (gyro) do eixo. */
  setMotionResolution(axis: number, unitsPer: number) {
    if (unitsPer > 0) {
      this.resolution.set(axis, unitsPer);
    }
  }

  /**
   * `count: false` só na primeira leitura: um botão que já estava pressionado
   * não desceu desde que a leitura começou.
   */
  setButton(button: ButtonId, down: boolean, count = true) {
    if (this.current.buttons[button] === down) {
      return;
    }
    this.current.buttons[button] = down;
    if (down && count) {
      this.current.presses[button] += 1;
    }
  }

  mainKey(code: number, down: boolean, count = true) {
    const button = MAIN_KEYS.get(code);
    if (button) {
      this.setButton(button, down, count);
    }
  }

  mainAxis(axis: number, value: number, count = true) {
    const { sticks, triggers } = this.current;
    if (axis === ABS_X) {
      sticks.left.x = stickValue(value);
    } else if (axis === ABS_Y) {
      sticks.left.y = stickValue(value);
    } else if (axis === ABS_RX) {
      sticks.right.x = stickValue(value);
    } else if (axis === ABS_RY) {
      sticks.right.y = stickValue(value);
    } else if (axis === ABS_Z) {
      triggers.l2 = value / 255;
    } else if (axis === ABS_RZ) {
      triggers.r2 = value / 255;
    } else if (axis === ABS_HAT0X) {
      this.setButton("dpadLeft", value < 0, count);
      this.setButton("dpadRight", value > 0, count);
    } else if (axis === ABS_HAT0Y) {
      this.setButton("dpadUp", value < 0, count);
      this.setButton("dpadDown", value > 0, count);
    }
  }

  motionAxis(axis: number, value: number) {
    const { accel, gyro } = this.current.motion;
    const scaled = value / (this.resolution.get(axis) ?? 1);
    if (axis === ABS_X) {
      accel.x = scaled;
    } else if (axis === ABS_Y) {
      accel.y = scaled;
    } else if (axis === ABS_Z) {
      accel.z = scaled;
    } else if (axis === ABS_RX) {
      gyro.x = scaled;
    } else if (axis === ABS_RY) {
      gyro.y = scaled;
    } else if (axis === ABS_RZ) {
      gyro.z = scaled;
    }
  }

  touchAxis(axis: number, value: number) {
    if (axis === ABS_MT_SLOT) {
      this.slot = value;
      return;
    }
    const slot = this.slots[this.slot] as Slot | undefined;
    if (!slot) {
      return;
    }
    if (axis === ABS_MT_TRACKING_ID) {
      slot.trackingId = value;
    } else if (axis === ABS_MT_POSITION_X) {
      slot.x = value;
    } else if (axis === ABS_MT_POSITION_Y) {
      slot.y = value;
    }
  }

  setSlot(index: number, slot: Slot) {
    if (index < SLOT_COUNT) {
      this.slots[index] = slot;
    }
  }

  /** Controle ausente: solta tudo, sem perder a contagem de descidas. */
  release() {
    const blank = emptyFrame();
    for (const button of BUTTONS) {
      this.current.buttons[button] = false;
    }
    this.current.sticks = blank.sticks;
    this.current.triggers = blank.triggers;
    this.current.motion = blank.motion;
    for (const slot of this.slots) {
      slot.trackingId = -1;
    }
    this.slot = 0;
  }

  snapshot(t: number): ControllerFrame {
    const { buttons, presses, sticks, triggers, motion } = this.current;
    const stick = (id: StickId) => ({
      x: round(sticks[id].x, 4),
      y: round(sticks[id].y, 4),
    });
    return {
      t: round(t, 1),
      samples: [],
      buttons: { ...buttons },
      presses: { ...presses },
      sticks: { left: stick("left"), right: stick("right") },
      triggers: { l2: round(triggers.l2, 4), r2: round(triggers.r2, 4) },
      touches: this.slots
        .filter((slot) => slot.trackingId >= 0)
        .map((slot) => ({
          id: slot.trackingId,
          x: round(slot.x / this.touchSize.width, 4),
          y: round(slot.y / this.touchSize.height, 4),
        })),
      motion: {
        accel: roundVec(motion.accel, 3),
        gyro: roundVec(motion.gyro, 2),
      },
    };
  }
}
