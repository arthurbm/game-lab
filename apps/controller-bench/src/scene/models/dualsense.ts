import { KIND, button, cluster, pose, stick } from "./types";
import type { SceneModel, Triple } from "./types";

const FACE: Triple = [0, 0.4, 0];

export const dualsense: SceneModel = {
  camera: {
    exploded: {
      azimuth: -24,
      frame: { height: 1.42, width: 1.45 },
      polar: 62,
      target: [0, -0.02, 0],
    },
    home: {
      azimuth: 0,
      frame: { height: 0.74, width: 1.18 },
      polar: 33,
      target: [0, 0, 0.06],
    },
    parts: {
      ...cluster(
        ["dpadUp", "dpadDown", "dpadLeft", "dpadRight", "share"],
        pose([-0.5, 0.2, -0.22], -16, 30, 0.62)
      ),
      ...cluster(
        ["triangle", "circle", "cross", "square", "options"],
        pose([0.5, 0.2, -0.22], 16, 30, 0.62)
      ),
      ...cluster(
        ["touchpad", "touch-surface", "ps", "lightbar"],
        pose([0, 0.2, -0.28], 0, 28, 0.66)
      ),
      ...cluster(
        ["l3", "stick-left"],
        pose([-0.32, 0.22, -0.06], -20, 46, 0.56)
      ),
      ...cluster(
        ["r3", "stick-right"],
        pose([0.32, 0.22, -0.06], 20, 46, 0.56)
      ),
      ...cluster(["l1", "l2"], pose([-0.52, 0.04, -0.5], -160, 66, 0.8)),
      ...cluster(["r1", "r2"], pose([0.52, 0.04, -0.5], 160, 66, 0.8)),
    },
  },
  id: "dualsense",
  name: "DualSense",
  nodes: {
    "shell-top": { explode: [0, 0, 0], kind: KIND.shell },
    "shell-bottom": {
      explode: [0, -0.5, 0],
      kind: KIND.shell,
      lines: [
        [-0.84, -0.3, 0.4],
        [0.84, -0.3, 0.4],
        [-0.45, -0.1, -0.2],
        [0.45, -0.1, -0.2],
      ],
    },
    triangle: button("triangle", FACE, [0, -0.015, 0]),
    circle: button("circle", FACE, [0, -0.015, 0]),
    cross: button("cross", FACE, [0, -0.015, 0]),
    square: button("square", FACE, [0, -0.015, 0]),
    dpadUp: button("dpadUp", FACE, [0, -0.012, 0]),
    dpadDown: button("dpadDown", FACE, [0, -0.012, 0]),
    dpadLeft: button("dpadLeft", FACE, [0, -0.012, 0]),
    dpadRight: button("dpadRight", FACE, [0, -0.012, 0]),
    share: button("share", [0, 0.3, 0], [0, -0.006, 0]),
    options: button("options", [0, 0.3, 0], [0, -0.006, 0]),
    ps: button("ps", [0, 0.22, 0], [0, -0.008, 0]),
    touchpad: {
      explode: [0, 0.72, 0],
      inner: "touch-surface",
      kind: KIND.touchpad,
      lines: [
        [-0.28, 0.27, -0.25],
        [0.28, 0.27, -0.25],
        [-0.36, 0.25, -0.6],
        [0.36, 0.25, -0.6],
      ],
      part: "touchpad",
      press: [0, -0.01, 0],
    },
    l1: button("l1", [0, 0.06, -0.42], [0, -0.012, 0.014]),
    r1: button("r1", [0, 0.06, -0.42], [0, -0.012, 0.014]),
    l2: { explode: [0, -0.2, -0.56], kind: KIND.trigger, part: "l2" },
    r2: { explode: [0, -0.2, -0.56], kind: KIND.trigger, part: "r2" },
    "stick-left": stick("left", 0.34),
    "stick-right": stick("right", 0.34),
    lightbar: {
      explode: [0, 0.36, 0],
      kind: KIND.light,
      lines: [],
      part: "lightbar",
    },
  },
  pad: { bottom: -0.26, halfWidth: 0.3, top: -0.6 },
  stick: { cap: 0.077, groove: 0.092, height: 0.17 },
  travel: { stick: 0.349066, trigger: 0.523599 },
};
