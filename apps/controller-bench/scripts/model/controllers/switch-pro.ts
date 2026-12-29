import type { V3 } from "../geometry";
import { cell } from "../print";
import type { ControllerBuild } from "../types";
import { MINUS, PLUS, RING, SQUARE, name } from "./glyphs";
import { LARF_COPYRIGHT, key, shoulders, stamp, stick } from "./larf";

const letter = (art: string) => ({ art, size: 0.084 });
const small = (art: string) => ({ art, size: 0.056 });

const LEFT_STICK: V3 = [-0.58, 0.17, -0.29];
const RIGHT_STICK: V3 = [0.27, 0.17, 0];

export const switchPro: ControllerBuild = {
  atlas: {
    art: {
      capture: cell(5, 0, SQUARE),
      circle: cell(1, 0, name("A", 160)),
      cross: cell(2, 0, name("B", 160)),
      l1: cell(0, 1, name("L")),
      l2: cell(1, 1, name("ZL")),
      options: cell(4, 1, PLUS),
      ps: cell(4, 0, RING),
      r1: cell(2, 1, name("R")),
      r2: cell(3, 1, name("ZR")),
      share: cell(5, 1, MINUS),
      square: cell(3, 0, name("Y", 160)),
      triangle: cell(0, 0, name("X", 160)),
    },
    height: 512,
    width: 1536,
  },
  copyright: LARF_COPYRIGHT,
  parts: {
    "shell-top": { crease: 62, file: "top_shell", smooth: 1 },
    "shell-bottom": { crease: 62, file: "bottom_shell", smooth: 1 },
    grips: { crease: 62, file: "extra", smooth: 1 },
    triangle: key(
      "y_button",
      "triangle",
      [0.555, 0.31, -0.43],
      letter("triangle")
    ),
    circle: key("b_button", "circle", [0.721, 0.3, -0.287], letter("circle")),
    cross: key("a_button", "cross", [0.555, 0.31, -0.142], letter("cross")),
    square: key("x_button", "square", [0.39, 0.31, -0.287], letter("square")),
    dpadUp: key("dpad_up", "dpadUp", [-0.322, 0.31, -0.1]),
    dpadDown: key("dpad_down", "dpadDown", [-0.322, 0.29, 0.1]),
    dpadLeft: key("dpad_left", "dpadLeft", [-0.42, 0.3, 0]),
    dpadRight: key("dpad_right", "dpadRight", [-0.224, 0.3, 0]),
    share: key("back_button", "share", [-0.26, 0.29, -0.447], small("share")),
    options: key(
      "start_button",
      "options",
      [0.26, 0.29, -0.445],
      small("options")
    ),
    ps: key("guide_button", "ps", [0.1485, 0.295, -0.2895], {
      art: "ps",
      size: 0.072,
    }),
    // No reader reports it, so the scene knows it as a piece, not as a part.
    capture: {
      decals: [stamp("capture", [-0.1495, 0.295, -0.2885], 0.05)],
      file: "misc",
      pivot: "middle",
    },
    ...shoulders({
      bumper: { pivot: [-0.57, 0.13, -0.64], touch: [-0.56, 0.12, -0.7] },
      trigger: { pivot: [-0.64, 0.02, -0.6], touch: [-0.62, -0.08, -0.66] },
    }),
    "stick-left": stick("left", LEFT_STICK),
    "stick-right": stick("right", RIGHT_STICK),
  },
};
