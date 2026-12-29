import type { V3 } from "../geometry";
import { cell } from "../print";
import type { ControllerBuild } from "../types";
import { CIRCLE, CROSS, RING, SQUARE, TRIANGLE, name } from "./glyphs";
import { LARF_COPYRIGHT, UP, key, mirror, shoulders, stick } from "./larf";

const LEFT_STICK: V3 = [-0.32, 0.2, -0.02];
const SYMBOL = 0.082;

export const dualsense: ControllerBuild = {
  atlas: {
    art: {
      circle: cell(1, 0, CIRCLE),
      cross: cell(2, 0, CROSS),
      l1: cell(0, 1, name("L1")),
      l2: cell(1, 1, name("L2")),
      ps: cell(4, 0, RING),
      r1: cell(2, 1, name("R1")),
      r2: cell(3, 1, name("R2")),
      square: cell(3, 0, SQUARE),
      triangle: cell(0, 0, TRIANGLE),
    },
    height: 512,
    width: 1280,
  },
  copyright: LARF_COPYRIGHT,
  parts: {
    "shell-top": { crease: 62, file: "top_shell", smooth: 1 },
    "shell-bottom": { crease: 62, file: "bottom_shell", smooth: 1 },
    triangle: key("y_button", "triangle", [0.64, 0.33, -0.446], {
      art: "triangle",
      size: SYMBOL,
    }),
    circle: key("b_button", "circle", [0.785, 0.32, -0.293], {
      art: "circle",
      size: SYMBOL,
    }),
    cross: key("a_button", "cross", [0.64, 0.32, -0.143], {
      art: "cross",
      size: SYMBOL,
    }),
    square: key("x_button", "square", [0.485, 0.33, -0.293], {
      art: "square",
      size: SYMBOL,
    }),
    dpadUp: key("dpad_up", "dpadUp", [-0.637, 0.33, -0.38]),
    dpadDown: key("dpad_down", "dpadDown", [-0.64, 0.33, -0.2]),
    dpadLeft: key("dpad_left", "dpadLeft", [-0.73, 0.33, -0.29]),
    dpadRight: key("dpad_right", "dpadRight", [-0.545, 0.33, -0.288]),
    share: key("back_button", "share", [-0.473, 0.32, -0.513]),
    options: key("start_button", "options", [0.473, 0.32, -0.513]),
    ps: key("guide_button", "ps", [0, 0.29, -0.005], { art: "ps", size: 0.09 }),
    touchpad: {
      anchors: {
        "touch-surface": { facing: UP, from: [-0.16, 0.3, -0.42] },
        touchpad: { facing: UP, from: [0.2, 0.3, -0.24] },
      },
      file: "touchpad",
      pivot: [0, 0.27, -0.44],
      smooth: 1,
    },
    ...shoulders({
      bumper: { pivot: [-0.63, 0.26, -0.65], touch: [-0.63, 0.13, -0.69] },
      trigger: { pivot: [-0.63, 0.01, -0.59], touch: [-0.63, -0.09, -0.66] },
    }),
    "stick-left": stick("left", LEFT_STICK),
    "stick-right": stick("right", mirror(LEFT_STICK)),
    lightbar: {
      anchors: { lightbar: { facing: UP, from: [0, 0.3, -0.209] } },
      file: "extra",
      light: true,
      pivot: "middle",
      smooth: 1,
    },
  },
};
