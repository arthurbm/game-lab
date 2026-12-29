import type { V3 } from "../geometry";
import { cell } from "../print";
import type { ControllerBuild } from "../types";
import { RING, name } from "./glyphs";
import { LARF_COPYRIGHT, key, shoulders, stick } from "./larf";

const LETTER = 0.078;
const letter = (art: string) => ({ art, size: LETTER });

const LEFT_STICK: V3 = [-0.53, 0.21, -0.26];
const RIGHT_STICK: V3 = [0.27, 0.21, 0.05];

export const xboxOne: ControllerBuild = {
  atlas: {
    art: {
      circle: cell(1, 0, name("B", 160)),
      cross: cell(2, 0, name("A", 160)),
      l1: cell(0, 1, name("LB")),
      l2: cell(1, 1, name("LT")),
      options: cell(
        4,
        1,
        `<path stroke-width="26" d="M56 72H200M56 128H200M56 184H200"/>`
      ),
      ps: cell(4, 0, RING),
      r1: cell(2, 1, name("RB")),
      r2: cell(3, 1, name("RT")),
      share: cell(
        5,
        0,
        `<path stroke-width="24" d="M96 160H48V48H168V88M96 96H208V208H96Z"/>`
      ),
      square: cell(3, 0, name("X", 160)),
      triangle: cell(0, 0, name("Y", 160)),
    },
    height: 512,
    width: 1536,
  },
  copyright: LARF_COPYRIGHT,
  parts: {
    "shell-top": { crease: 62, file: "top_shell", smooth: 1 },
    "shell-bottom": { crease: 62, file: "bottom_shell", smooth: 1 },
    front: { crease: 62, file: "extra", smooth: 1 },
    triangle: key(
      "y_button",
      "triangle",
      [0.529, 0.34, -0.4],
      letter("triangle")
    ),
    circle: key("b_button", "circle", [0.67, 0.3, -0.26], letter("circle")),
    cross: key("a_button", "cross", [0.527, 0.32, -0.1225], letter("cross")),
    square: key("x_button", "square", [0.3875, 0.34, -0.26], letter("square")),
    dpadUp: key("dpad_up", "dpadUp", [-0.267, 0.32, -0.03]),
    dpadDown: key("dpad_down", "dpadDown", [-0.267, 0.28, 0.18]),
    dpadLeft: key("dpad_left", "dpadLeft", [-0.37, 0.3, 0.076]),
    dpadRight: key("dpad_right", "dpadRight", [-0.164, 0.3, 0.076]),
    share: key("back_button", "share", [-0.1495, 0.33, -0.2615], {
      art: "share",
      size: 0.048,
    }),
    options: key("start_button", "options", [0.1495, 0.33, -0.2615], {
      art: "options",
      size: 0.048,
    }),
    ps: key("guide_button", "ps", [0, 0.31, -0.474], { art: "ps", size: 0.12 }),
    ...shoulders({
      bumper: { pivot: [-0.48, 0.16, -0.61], touch: [-0.52, 0.16, -0.65] },
      trigger: { pivot: [-0.59, 0.08, -0.52], touch: [-0.59, -0.07, -0.68] },
    }),
    "stick-left": stick("left", LEFT_STICK),
    "stick-right": stick("right", RIGHT_STICK),
  },
};
