import { BUTTONS } from "@lab/controller/contract";
import type { ButtonId, StickId } from "@lab/controller/contract";

import type { PartId } from "./contract";

export const PART_IDS: PartId[] = [
  ...BUTTONS,
  "stick-left",
  "stick-right",
  "touch-surface",
  "lightbar",
];

type Triple = [number, number, number];

/** How ink spreads over the part. The numbers mirror the shader's. */
export const KIND = {
  plain: 0,
  shell: 1,
  stick: 2,
  touchpad: 3,
  light: 4,
  trigger: 5,
} as const;

export interface NodeSpec {
  kind: number;
  /** The mesh's main part and, when there is one, its inner region's part. */
  part?: PartId;
  inner?: PartId;
  /** Offset in the exploded view. */
  explode: Triple;
  /** How far the part moves when the button is fully down. */
  press?: Triple;
}

const button = (part: ButtonId, explode: Triple, press: Triple): NodeSpec => ({
  kind: KIND.plain,
  part,
  explode,
  press,
});

const stick = (side: StickId): NodeSpec => ({
  kind: KIND.stick,
  part: `stick-${side}`,
  inner: side === "left" ? "l3" : "r3",
  explode: [0, 0.34, 0],
  press: [0, -0.024, 0],
});

/** One entry per GLB node (see scripts/build-model.ts). */
export const NODES: Record<string, NodeSpec> = {
  "shell-top": { kind: KIND.shell, explode: [0, 0, 0] },
  "shell-bottom": { kind: KIND.shell, explode: [0, -0.62, 0] },
  ports: { kind: KIND.plain, explode: [0, -0.36, 0] },
  triangle: button("triangle", [0, 0.4, 0], [0, -0.015, 0]),
  circle: button("circle", [0, 0.4, 0], [0, -0.015, 0]),
  cross: button("cross", [0, 0.4, 0], [0, -0.015, 0]),
  square: button("square", [0, 0.4, 0], [0, -0.015, 0]),
  dpadUp: button("dpadUp", [0, 0.4, 0], [0, -0.014, 0]),
  dpadDown: button("dpadDown", [0, 0.4, 0], [0, -0.014, 0]),
  dpadLeft: button("dpadLeft", [0, 0.4, 0], [0, -0.014, 0]),
  dpadRight: button("dpadRight", [0, 0.4, 0], [0, -0.014, 0]),
  share: button("share", [0, 0.3, 0], [0, -0.004, 0]),
  options: button("options", [0, 0.3, 0], [0, -0.004, 0]),
  ps: button("ps", [0, 0.22, 0], [0, -0.008, 0]),
  touchpad: {
    kind: KIND.touchpad,
    part: "touchpad",
    inner: "touch-surface",
    explode: [0, 0.72, 0],
    press: [0, -0.012, 0],
  },
  "light-strip": {
    kind: KIND.light,
    part: "lightbar",
    explode: [0, 0.72, 0],
  },
  l1: button("l1", [0, 0.06, -0.42], [0, -0.014, 0.016]),
  r1: button("r1", [0, 0.06, -0.42], [0, -0.014, 0.016]),
  l2: { kind: KIND.trigger, part: "l2", explode: [0, -0.2, -0.56] },
  r2: { kind: KIND.trigger, part: "r2", explode: [0, -0.2, -0.56] },
  "stick-left": stick("left"),
  "stick-right": stick("right"),
  lightbar: { kind: KIND.light, part: "lightbar", explode: [0, -0.34, -0.4] },
};

/** Travel from the original model (info.txt), in radians. */
export const TRIGGER_TRAVEL = 0.575959;
export const STICK_TRAVEL = 0.436332;

/** The touchpad's flat area, in model space. */
export const PAD = { halfWidth: 0.33, top: -0.432, bottom: -0.1 };
