import { KIND, button, cluster, pose, stick } from "./types";
import type { SceneModel, Triple } from "./types";

const FACE: Triple = [0, 0.4, 0];

export const xboxOne: SceneModel = {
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
        pose([-0.3, 0.24, 0.04], -14, 32, 0.6)
      ),
      ...cluster(
        ["triangle", "circle", "cross", "square"],
        pose([0.5, 0.22, -0.22], 16, 30, 0.6)
      ),
      ...cluster(
        ["share", "options", "ps"],
        pose([0, 0.26, -0.32], 0, 26, 0.6)
      ),
      ...cluster(
        ["l3", "stick-left"],
        pose([-0.5, 0.22, -0.26], -18, 44, 0.56)
      ),
      ...cluster(["r3", "stick-right"], pose([0.27, 0.22, 0.04], 18, 44, 0.56)),
      ...cluster(["l1", "l2"], pose([-0.46, 0.04, -0.48], -162, 68, 0.8)),
      ...cluster(["r1", "r2"], pose([0.46, 0.04, -0.48], 162, 68, 0.8)),
    },
  },
  id: "xbox-one",
  name: "Xbox One",
  nodes: {
    "shell-top": { explode: [0, 0, 0], kind: KIND.shell },
    "shell-bottom": {
      explode: [0, -0.6, 0],
      kind: KIND.shell,
      lines: [
        [-0.82, -0.2, 0.45],
        [0.82, -0.2, 0.45],
        [-0.45, -0.1, -0.2],
        [0.45, -0.1, -0.2],
      ],
    },
    front: { explode: [0, 0, -0.36], kind: KIND.plain },
    triangle: button("triangle", FACE, [0, -0.018, 0]),
    circle: button("circle", FACE, [0, -0.018, 0]),
    cross: button("cross", FACE, [0, -0.018, 0]),
    square: button("square", FACE, [0, -0.018, 0]),
    dpadUp: button("dpadUp", FACE, [0, -0.012, 0]),
    dpadDown: button("dpadDown", FACE, [0, -0.012, 0]),
    dpadLeft: button("dpadLeft", FACE, [0, -0.012, 0]),
    dpadRight: button("dpadRight", FACE, [0, -0.012, 0]),
    share: button("share", [0, 0.3, 0], [0, -0.01, 0]),
    options: button("options", [0, 0.3, 0], [0, -0.01, 0]),
    ps: button("ps", [0, 0.3, 0], [0, -0.01, 0]),
    l1: button("l1", [0, 0.06, -0.42], [0, -0.012, 0.014]),
    r1: button("r1", [0, 0.06, -0.42], [0, -0.012, 0.014]),
    l2: { explode: [0, -0.2, -0.56], kind: KIND.trigger, part: "l2" },
    r2: { explode: [0, -0.2, -0.56], kind: KIND.trigger, part: "r2" },
    "stick-left": stick("left", 0.36),
    "stick-right": stick("right", 0.36),
  },
  stick: { cap: 0.067, groove: 0.084, height: 0.175 },
  travel: { stick: 0.349066, trigger: 0.436332 },
};
