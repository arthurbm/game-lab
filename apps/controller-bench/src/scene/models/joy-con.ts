import { KIND, button, cluster, pose, stick } from "./types";
import type { NodeSpec, SceneModel, Triple } from "./types";

const FACE: Triple = [0, 0.3, 0];
/** The rail with its two side buttons, which no reader reports. */
const railPiece: NodeSpec = {
  explode: [0, -0.4, 0],
  kind: KIND.plain,
  lines: [],
};

export const joyCon: SceneModel = {
  camera: {
    exploded: {
      azimuth: -24,
      frame: { height: 1.05, width: 1.3 },
      polar: 56,
      target: [0, -0.02, -0.06],
    },
    home: {
      azimuth: 0,
      frame: { height: 0.7, width: 1.1162 },
      polar: 26,
      target: [0, 0, 0.03],
    },
    parts: {
      ...cluster(
        ["dpadUp", "dpadDown", "dpadLeft", "dpadRight"],
        pose([-0.46, 0.08, 0.02], -14, 30, 0.56)
      ),
      share: pose([-0.42, 0.08, -0.44], -14, 28, 0.56),
      ...cluster(
        ["triangle", "circle", "cross", "square", "options"],
        pose([0.46, 0.08, -0.36], 14, 30, 0.56)
      ),
      ps: pose([0.44, 0.08, 0.22], 14, 30, 0.56),
      ...cluster(["l3", "stick-left"], pose([-0.5, 0.1, -0.34], -18, 44, 0.52)),
      ...cluster(["r3", "stick-right"], pose([0.5, 0.1, 0.04], 18, 44, 0.52)),
      ...cluster(["l1", "l2"], pose([-0.46, 0, -0.56], -164, 70, 0.6)),
      ...cluster(["r1", "r2"], pose([0.46, 0, -0.56], 164, 70, 0.6)),
    },
  },
  id: "joy-con",
  name: "Joy-Con",
  nodes: {
    "body-left": { explode: [0, 0, 0], kind: KIND.shell },
    "body-right": { explode: [0, 0, 0], kind: KIND.shell },
    "rail-left": {
      explode: [0, -0.4, 0],
      kind: KIND.shell,
      lines: [
        [-0.24, 0, -0.55],
        [-0.24, 0, 0.55],
      ],
    },
    "rail-right": {
      explode: [0, -0.4, 0],
      kind: KIND.shell,
      lines: [
        [0.24, 0, -0.55],
        [0.24, 0, 0.55],
      ],
    },
    "sl-left": railPiece,
    "sr-left": railPiece,
    "sr-right": railPiece,
    "sl-right": railPiece,
    triangle: button("triangle", FACE, [0, -0.014, 0]),
    circle: button("circle", FACE, [0, -0.014, 0]),
    cross: button("cross", FACE, [0, -0.014, 0]),
    square: button("square", FACE, [0, -0.014, 0]),
    dpadUp: button("dpadUp", FACE, [0, -0.014, 0]),
    dpadDown: button("dpadDown", FACE, [0, -0.014, 0]),
    dpadLeft: button("dpadLeft", FACE, [0, -0.014, 0]),
    dpadRight: button("dpadRight", FACE, [0, -0.014, 0]),
    share: button("share", FACE, [0, -0.006, 0]),
    options: button("options", FACE, [0, -0.006, 0]),
    ps: button("ps", FACE, [0, -0.006, 0]),
    capture: { explode: FACE, kind: KIND.plain },
    l1: button("l1", [0, 0.06, -0.3], [0, -0.008, 0.01]),
    r1: button("r1", [0, 0.06, -0.3], [0, -0.008, 0.01]),
    // ZL and ZR are plain buttons: they click, they do not travel.
    l2: button("l2", [0, -0.2, -0.36], [0, 0, 0.018]),
    r2: button("r2", [0, -0.2, -0.36], [0, 0, 0.018]),
    "stick-left": stick("left", 0.3),
    "stick-right": stick("right", 0.3),
  },
  stick: { cap: 0.079, groove: 0.09, height: 0.078 },
  travel: { stick: 0.349066, trigger: 0 },
};
