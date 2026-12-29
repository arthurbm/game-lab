import { add } from "../geometry";
import type { V3 } from "../geometry";
import { cell } from "../print";
import type { ControllerBuild, PartSpec } from "../types";
import { RING, name } from "./glyphs";
import { AWAY, BACK, LARF_COPYRIGHT, UP, key, stamp, stick } from "./larf";

/** Each half comes centred on its own: this sets them side by side. */
const LEFT: V3 = [-0.46, 0, 0];
const RIGHT: V3 = [0.46, 0, 0];
const LEFT_FILES = "Left Joycon";
const RIGHT_FILES = "Right Joycon";

const half = (folder: string, place: V3) => ({
  button: (
    file: string,
    id: string,
    top: V3,
    print?: { art: string; size: number }
  ): PartSpec => ({
    ...key(`${folder}/${file}`, id, add(top, place), print),
    offset: place,
  }),
  /** Straight sides: rounding would only make them wavy. */
  flat: (file: string, at: V3 = [0, 0, 0]): PartSpec => ({
    file: `${folder}/${file}`,
    offset: add(place, at),
    pivot: "middle",
  }),
  shell: (file: string, pivot: V3 | "middle" = "middle"): PartSpec => ({
    crease: 62,
    file: `${folder}/${file}`,
    offset: place,
    pivot,
    smooth: 1,
  }),
  shoulder: (
    file: string,
    id: "l1" | "r1" | "l2" | "r2",
    pivot: V3,
    touch: V3,
    size: number
  ): PartSpec => ({
    anchors: { [id]: { facing: BACK, from: add(touch, place) } },
    decals: [
      {
        art: id,
        center: add(touch, place),
        facing: AWAY,
        size: [size, size],
        up: [0, -1, 0],
      },
    ],
    file: `${folder}/${file}`,
    offset: add(pivot, place),
    pivot: add(pivot, place),
    smooth: 1,
  }),
  stick: (side: "left" | "right", pivot: V3): PartSpec => {
    const spec = stick(side, add(pivot, place));
    return {
      ...spec,
      file: [spec.file].flat().map((file) => `${folder}/${file}`),
    };
  },
});

const left = half(LEFT_FILES, LEFT);
const right = half(RIGHT_FILES, RIGHT);

/** The left half's round buttons carry only an arrow. */
const arrow = (file: string, id: string, top: V3, up: V3): PartSpec => ({
  ...left.button(file, id, top),
  decals: [
    {
      art: "arrow",
      center: add(top, LEFT),
      facing: UP,
      size: [0.045, 0.045],
      up,
    },
  ],
});

const letter = (art: string) => ({ art, size: 0.06 });

export const joyCon: ControllerBuild = {
  atlas: {
    art: {
      arrow: cell(
        5,
        0,
        `<path d="M128 50L226 206H30Z" fill="#fff" stroke="none"/>`
      ),
      capture: cell(5, 1, `<circle cx="128" cy="128" r="80"/>`),
      circle: cell(1, 0, name("A", 160)),
      cross: cell(2, 0, name("B", 160)),
      l1: cell(0, 1, name("L", 170)),
      l2: cell(1, 1, name("ZL", 150)),
      ps: cell(4, 0, RING),
      r1: cell(2, 1, name("R", 170)),
      r2: cell(3, 1, name("ZR", 150)),
      square: cell(3, 0, name("Y", 160)),
      triangle: cell(0, 0, name("X", 160)),
    },
    height: 512,
    width: 1536,
  },
  copyright: LARF_COPYRIGHT,
  parts: {
    "body-left": left.shell("top_shell", LEFT),
    "body-right": right.shell("top_shell", RIGHT),
    "rail-left": left.shell("bottom_shell"),
    "rail-right": right.shell("bottom_shell"),
    "sl-left": left.flat("paddle1", [0.3, 0, -0.34]),
    "sr-left": left.flat("paddle3", [0.3, 0, 0.28]),
    "sr-right": right.flat("paddle2", [-0.32, 0, -0.34]),
    "sl-right": right.flat("paddle4", [-0.32, 0, 0.27]),
    triangle: right.button(
      "x_button",
      "triangle",
      [0.0495, 0.115, -0.4345],
      letter("triangle")
    ),
    circle: right.button(
      "a_button",
      "circle",
      [0.157, 0.115, -0.331],
      letter("circle")
    ),
    cross: right.button(
      "b_button",
      "cross",
      [0.0495, 0.115, -0.227],
      letter("cross")
    ),
    square: right.button(
      "y_button",
      "square",
      [-0.0605, 0.115, -0.331],
      letter("square")
    ),
    dpadUp: arrow("dpad_up", "dpadUp", [-0.0655, 0.115, -0.0575], AWAY),
    dpadDown: arrow("dpad_down", "dpadDown", [-0.0655, 0.115, 0.15], [0, 0, 1]),
    dpadLeft: arrow(
      "dpad_left",
      "dpadLeft",
      [-0.1755, 0.115, 0.0465],
      [-1, 0, 0]
    ),
    dpadRight: arrow(
      "dpad_right",
      "dpadRight",
      [0.0425, 0.115, 0.0465],
      [1, 0, 0]
    ),
    share: {
      ...left.button("back_button", "share", [0.0755, 0.1, -0.556]),
      smooth: 0,
    },
    options: {
      ...right.button("start_button", "options", [-0.0915, 0.1, -0.5435]),
      smooth: 0,
    },
    ps: right.button("guide_button", "ps", [-0.029, 0.1, 0.32], {
      art: "ps",
      size: 0.088,
    }),
    // No reader reports it, so the scene knows it as a piece, not as a part.
    capture: {
      // Lifted a little: the body around it sinks half of it otherwise.
      ...left.flat("misc", [0, 0.012, 0]),
      decals: [stamp("capture", add([0.0085, 0.096, 0.3125], LEFT), 0.058)],
    },
    l1: left.shoulder(
      "left_bumper",
      "l1",
      [-0.1, 0.1, -0.7],
      [-0.03, 0.015, -0.7],
      0.05
    ),
    r1: right.shoulder(
      "right_bumper",
      "r1",
      [0.1, 0.015, -0.64],
      [0.02, 0.015, -0.7],
      0.05
    ),
    l2: left.shoulder(
      "left_trigger",
      "l2",
      [-0.09, -0.07, -0.59],
      [-0.07, -0.12, -0.65],
      0.075
    ),
    r2: right.shoulder(
      "right_trigger",
      "r2",
      [0.07, -0.07, -0.59],
      [0.05, -0.12, -0.65],
      0.075
    ),
    "stick-left": left.stick("left", [-0.065, 0.07, -0.343]),
    "stick-right": right.stick("right", [0.045, 0.07, 0.055]),
  },
};
