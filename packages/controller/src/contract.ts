/**
 * Contrato entre leitura do controle (servidor), store, cena 3D, diagnóstico e UI.
 * Mudou aqui, mudou para todos: não altere sem combinar.
 */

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

/** Dedo no touchpad. x e y de 0 a 1, origem no canto superior esquerdo. */
export interface Touch extends Vec2 {
  id: number;
}

/** Fotografia completa do controle em um instante. */
export interface ControllerFrame {
  /** Relógio monotônico do servidor, em ms. */
  t: number;
  buttons: Record<ButtonId, boolean>;
  /**
   * Total de vezes que cada botão desceu desde que a leitura começou.
   * Cobre toques curtos que caem entre dois frames enviados à página.
   */
  presses: Record<ButtonId, number>;
  /** -1 a 1. x positivo = direita, y positivo = para baixo. Sem zona morta. */
  sticks: Record<StickId, Vec2>;
  /** 0 (solto) a 1 (fundo). */
  triggers: Record<TriggerId, number>;
  touches: Touch[];
  /** accel em g, gyro em graus por segundo, nos eixos crus do evdev. */
  motion: { accel: Vec3; gyro: Vec3 };
}

/** Nunca inclui o endereço do controle: o repositório é público. */
export interface ControllerInfo {
  name: string;
  /** Ex.: "0xb408". */
  hardwareVersion: string | null;
  /** Ex.: "0xa007". */
  firmwareVersion: string | null;
  connection: "usb" | "bluetooth";
  /** level vai de 0 a 1. */
  battery: { level: number; charging: boolean } | null;
}

export type StreamEvent =
  | { type: "connected"; info: ControllerInfo }
  | {
      type: "disconnected";
      reason: "not-found" | "unplugged" | "no-permission";
    }
  | { type: "frame"; frame: ControllerFrame };

/** GET, text/event-stream. Cada `data:` é um StreamEvent em JSON. */
export const STREAM_PATH = "/api/controller/stream";

export const emptyFrame = (): ControllerFrame => {
  const fill = <T>(value: T) =>
    Object.fromEntries(BUTTONS.map((b) => [b, value])) as Record<ButtonId, T>;
  return {
    t: 0,
    buttons: fill(false),
    presses: fill(0),
    sticks: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } },
    triggers: { l2: 0, r2: 0 },
    touches: [],
    motion: { accel: { x: 0, y: 0, z: 0 }, gyro: { x: 0, y: 0, z: 0 } },
  };
};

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
