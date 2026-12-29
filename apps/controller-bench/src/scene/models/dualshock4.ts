import { KIND, button, cluster, pose, stick } from "./types";
import type { SceneModel, Triple } from "./types";

const FACE: Triple = [0, 0.4, 0];

export const dualshock4: SceneModel = {
  camera: {
    exploded: {
      azimuth: -24,
      frame: { height: 1.42, width: 1.45 },
      polar: 62,
      target: [0, -0.11, 0.02],
    },
    home: {
      azimuth: 0,
      frame: { height: 0.74, width: 1.18 },
      polar: 33,
      target: [0, -0.02, 0.14],
    },
    parts: {
      ...cluster(
        ["dpadUp", "dpadDown", "dpadLeft", "dpadRight", "share"],
        pose([-0.5, 0.1, -0.08], -16, 30, 0.62)
      ),
      ...cluster(
        ["triangle", "circle", "cross", "square", "options"],
        pose([0.5, 0.1, -0.08], 16, 30, 0.62)
      ),
      ...cluster(
        ["touchpad", "touch-surface", "ps"],
        pose([0, 0.1, -0.14], 0, 28, 0.62)
      ),
      ...cluster(
        ["l3", "stick-left"],
        pose([-0.33, 0.14, 0.08], -20, 46, 0.56)
      ),
      ...cluster(["r3", "stick-right"], pose([0.33, 0.14, 0.08], 20, 46, 0.56)),
      ...cluster(["l1", "l2"], pose([-0.52, 0, -0.35], -160, 66, 0.8)),
      ...cluster(["r1", "r2"], pose([0.52, 0, -0.35], 160, 66, 0.8)),
      lightbar: pose([0, 0, -0.4], -176, 66, 0.72),
    },
  },
  // From the front, the visible light is the touchpad's strip, not the back bar.
  frontLight: {
    at: [0.2, 0.012, 0],
    node: "light-strip",
    visibleLike: "touch-surface",
  },
  id: "dualshock4",
  name: "DualShock 4",
  nodes: {
    "shell-top": { explode: [0, 0, 0], kind: KIND.shell },
    "shell-bottom": {
      explode: [0, -0.62, 0],
      kind: KIND.shell,
      lines: [
        [-0.839, -0.44, 0.563],
        [0.837, -0.44, 0.562],
        [-0.473, -0.15, -0.236],
        [0.471, -0.15, -0.235],
      ],
    },
    ports: { explode: [0, -0.36, 0], kind: KIND.plain, lines: [] },
    triangle: button("triangle", FACE, [0, -0.015, 0]),
    circle: button("circle", FACE, [0, -0.015, 0]),
    cross: button("cross", FACE, [0, -0.015, 0]),
    square: button("square", FACE, [0, -0.015, 0]),
    dpadUp: button("dpadUp", FACE, [0, -0.014, 0]),
    dpadDown: button("dpadDown", FACE, [0, -0.014, 0]),
    dpadLeft: button("dpadLeft", FACE, [0, -0.014, 0]),
    dpadRight: button("dpadRight", FACE, [0, -0.014, 0]),
    share: button("share", [0, 0.3, 0], [0, -0.004, 0]),
    options: button("options", [0, 0.3, 0], [0, -0.004, 0]),
    ps: button("ps", [0, 0.22, 0], [0, -0.008, 0]),
    touchpad: {
      explode: [0, 0.72, 0],
      inner: "touch-surface",
      kind: KIND.touchpad,
      lines: [
        [-0.3, 0.19, -0.13],
        [0.3, 0.19, -0.13],
        [-0.3, 0.19, -0.4],
        [0.3, 0.19, -0.4],
      ],
      part: "touchpad",
      press: [0, -0.012, 0],
    },
    "light-strip": {
      explode: [0, 0.72, 0],
      kind: KIND.light,
      lines: [],
      part: "lightbar",
    },
    l1: button("l1", [0, 0.06, -0.42], [0, -0.014, 0.016]),
    r1: button("r1", [0, 0.06, -0.42], [0, -0.014, 0.016]),
    l2: { explode: [0, -0.2, -0.56], kind: KIND.trigger, part: "l2" },
    r2: { explode: [0, -0.2, -0.56], kind: KIND.trigger, part: "r2" },
    "stick-left": stick("left", 0.34),
    "stick-right": stick("right", 0.34),
    lightbar: { explode: [0, -0.34, -0.4], kind: KIND.light, part: "lightbar" },
  },
  pad: { bottom: -0.1, halfWidth: 0.33, top: -0.432 },
  stick: { cap: 0.078, groove: 0.093, height: 0.15 },
  // From the original model (info.txt).
  travel: { stick: 0.436332, trigger: 0.575959 },
};
