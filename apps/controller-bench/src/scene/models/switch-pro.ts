import { KIND, button, cluster, pose, stick } from "./types";
import type { SceneModel, Triple } from "./types";

const FACE: Triple = [0, 0.4, 0];

export const switchPro: SceneModel = {
  camera: {
    exploded: {
      azimuth: -24,
      frame: { height: 1.36, width: 1.45 },
      polar: 62,
      target: [0, -0.08, 0],
    },
    home: {
      azimuth: 0,
      frame: { height: 0.74, width: 1.18 },
      polar: 33,
      target: [0, 0, 0.06],
    },
    parts: {
      ...cluster(
        ["dpadUp", "dpadDown", "dpadLeft", "dpadRight"],
        pose([-0.34, 0.22, -0.02], -14, 32, 0.6)
      ),
      ...cluster(
        ["triangle", "circle", "cross", "square"],
        pose([0.52, 0.2, -0.24], 16, 30, 0.6)
      ),
      ...cluster(
        ["share", "options", "ps"],
        pose([0, 0.24, -0.32], 0, 26, 0.6)
      ),
      ...cluster(
        ["l3", "stick-left"],
        pose([-0.54, 0.2, -0.28], -18, 44, 0.56)
      ),
      ...cluster(["r3", "stick-right"], pose([0.27, 0.2, 0], 18, 44, 0.56)),
      ...cluster(["l1", "l2"], pose([-0.5, 0.02, -0.5], -162, 68, 0.8)),
      ...cluster(["r1", "r2"], pose([0.5, 0.02, -0.5], 162, 68, 0.8)),
    },
  },
  id: "switch-pro",
  name: "Nintendo Switch Pro",
  nodes: {
    "shell-top": { explode: [0, 0, 0], kind: KIND.shell },
    "shell-bottom": {
      explode: [0, -0.6, 0],
      kind: KIND.shell,
      lines: [
        [-0.6, 0, 0.1],
        [0.6, 0, 0.1],
        [-0.6, 0, -0.4],
        [0.6, 0, -0.4],
      ],
    },
    grips: {
      explode: [0, -0.3, 0.12],
      kind: KIND.shell,
      lines: [],
    },
    triangle: button("triangle", FACE, [0, -0.018, 0]),
    circle: button("circle", FACE, [0, -0.018, 0]),
    cross: button("cross", FACE, [0, -0.018, 0]),
    square: button("square", FACE, [0, -0.018, 0]),
    dpadUp: button("dpadUp", FACE, [0, -0.012, 0]),
    dpadDown: button("dpadDown", FACE, [0, -0.012, 0]),
    dpadLeft: button("dpadLeft", FACE, [0, -0.012, 0]),
    dpadRight: button("dpadRight", FACE, [0, -0.012, 0]),
    share: button("share", [0, 0.3, 0], [0, -0.006, 0]),
    options: button("options", [0, 0.3, 0], [0, -0.006, 0]),
    ps: button("ps", [0, 0.3, 0], [0, -0.006, 0]),
    capture: { explode: [0, 0.3, 0], kind: KIND.plain },
    l1: button("l1", [0, 0.06, -0.42], [0, -0.012, 0.014]),
    r1: button("r1", [0, 0.06, -0.42], [0, -0.012, 0.014]),
    // ZL and ZR are plain buttons: they click, they do not travel.
    l2: button("l2", [0, -0.2, -0.56], [0, 0, 0.022]),
    r2: button("r2", [0, -0.2, -0.56], [0, 0, 0.022]),
    "stick-left": stick("left", 0.36),
    "stick-right": stick("right", 0.36),
  },
  stick: { cap: 0.078, groove: 0.093, height: 0.17 },
  travel: { stick: 0.349066, trigger: 0 },
};
