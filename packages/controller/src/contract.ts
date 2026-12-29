/**
 * What every controller source produces and every consumer reads: the store, the
 * 3D scene, the diagnosis and the UI. Changing it changes all of them.
 */

/** Named after the DualShock 4, but they mean positions: `cross` is the bottom face button. */
export const BUTTONS = [
  "cross",
  "circle",
  "square",
  "triangle",
  "dpadUp",
  "dpadDown",
  "dpadLeft",
  "dpadRight",
  "l1",
  "r1",
  "l2",
  "r2",
  "l3",
  "r3",
  "share",
  "options",
  "ps",
  "touchpad",
] as const;

export type ButtonId = (typeof BUTTONS)[number];
export type StickId = "left" | "right";
export type TriggerId = "l2" | "r2";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Vec3 extends Vec2 {
  z: number;
}

/** A finger on the touchpad. x and y go from 0 to 1, origin at the top left. */
export interface Touch extends Vec2 {
  id: number;
}

/** A complete snapshot of the controller at one instant. */
export interface ControllerFrame {
  /** The source's monotonic clock, in ms. */
  t: number;
  buttons: Record<ButtonId, boolean>;
  /**
   * How many times each button has gone down since reading started. Covers
   * short taps that fall between two frames.
   */
  presses: Record<ButtonId, number>;
  /** -1 to 1. Positive x is right, positive y is down. No dead zone. */
  sticks: Record<StickId, Vec2>;
  /** 0 (released) to 1 (fully pressed). */
  triggers: Record<TriggerId, number>;
  touches: Touch[];
  /** accel in g, gyro in degrees per second. */
  motion: { accel: Vec3; gyro: Vec3 };
  /**
   * When each raw reading since the previous frame arrived, in ms. Frames are
   * capped at screen rate; these are not, so signal stability uses them.
   */
  samples: number[];
}

export const CONTROLLER_MODELS = [
  "dualshock4",
  "dualsense",
  "xbox-one",
  "switch-pro",
  "joy-con",
  "unknown",
] as const;
export type ControllerModel = (typeof CONTROLLER_MODELS)[number];

/** Where a reading comes from. "linux" exists only in local development. */
export const SOURCES = ["linux", "webhid", "gamepad", "simulator"] as const;
export type SourceId = (typeof SOURCES)[number];

/** What this source can read from this controller. The rest stays untested. */
export interface Capabilities {
  buttons: ButtonId[];
  /** false when L2 and R2 are plain buttons, as on Switch controllers. */
  analogTriggers: boolean;
  /**
   * The sticks this source can place. Absent means both: only a lone Joy-Con or
   * a layout the browser does not know has fewer.
   */
  sticks?: StickId[];
  touchpad: boolean;
  motion: boolean;
  rumble: boolean;
}

/** Never includes the controller's address: reports can be shared. */
export interface ControllerInfo {
  model: ControllerModel;
  source: SourceId;
  /** As the device or browser reports it. */
  name: string;
  capabilities: Capabilities;
  /** E.g. "0xb408". */
  hardwareVersion: string | null;
  /** E.g. "0xa007". */
  firmwareVersion: string | null;
  connection: "usb" | "bluetooth" | "unknown";
  /** level goes from 0 to 1. */
  battery: { level: number; charging: boolean } | null;
}

export type DisconnectReason =
  | "not-found"
  | "unplugged"
  | "no-permission"
  | "server";

export type StreamEvent =
  | { type: "connected"; info: ControllerInfo }
  | { type: "disconnected"; reason: DisconnectReason }
  | { type: "frame"; frame: ControllerFrame };

/** GET, text/event-stream. Each `data:` is a StreamEvent as JSON. */
export const STREAM_PATH = "/api/controller/stream";

export const FULL_DUALSHOCK4: Capabilities = {
  analogTriggers: true,
  buttons: [...BUTTONS],
  motion: true,
  rumble: false,
  touchpad: true,
};

const everyButton = <T>(value: T) =>
  Object.fromEntries(BUTTONS.map((button) => [button, value])) as Record<
    ButtonId,
    T
  >;

export const emptyFrame = (): ControllerFrame => ({
  buttons: everyButton(false),
  motion: { accel: { x: 0, y: 0, z: 0 }, gyro: { x: 0, y: 0, z: 0 } },
  presses: everyButton(0),
  samples: [],
  sticks: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } },
  t: 0,
  touches: [],
  triggers: { l2: 0, r2: 0 },
});

// Replaced by app messages in the i18n pass.
export const BUTTON_LABELS: Record<ButtonId, string> = {
  cross: "Xis",
  circle: "Círculo",
  square: "Quadrado",
  triangle: "Triângulo",
  dpadUp: "Direcional para cima",
  dpadDown: "Direcional para baixo",
  dpadLeft: "Direcional para a esquerda",
  dpadRight: "Direcional para a direita",
  l1: "L1",
  r1: "R1",
  l2: "L2",
  r2: "R2",
  l3: "L3 (clique do analógico esquerdo)",
  r3: "R3 (clique do analógico direito)",
  share: "Share",
  options: "Options",
  ps: "Botão PS",
  touchpad: "Clique do touchpad",
};
