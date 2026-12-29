import { RayMesh, add } from "../geometry";
import type { Mesh, V3 } from "../geometry";
import { cell, lettering } from "../print";
import type { Art, Decal } from "../print";
import type { ControllerBuild, PartSpec } from "../types";

const speakerHoles = [5, 4, 3]
  .flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => {
      const x = 256 + (i - (count - 1) / 2) * 92;
      return `<circle cx="${x}" cy="${48 + row * 80}" r="25" fill="#fff" stroke="none"/>`;
    })
  )
  .join("");

const barcode = Array.from({ length: 46 }, (_, i) => {
  const thick = [5, 9, 5, 13, 5, 7][(i * 7) % 6];
  return `<rect x="${330 + i * 14.6}" y="150" width="${thick * 0.62}" height="58" fill="#fff" stroke="none"/>`;
}).join("");

const ART = {
  triangle: cell(0, 0, `<path d="M128 34L222 196H34Z"/>`),
  circle: cell(1, 0, `<circle cx="128" cy="128" r="88"/>`),
  cross: cell(2, 0, `<path d="M50 50L206 206M206 50L50 206"/>`),
  square: cell(3, 0, `<rect x="48" y="48" width="160" height="160"/>`),
  ps: cell(
    4,
    0,
    `<circle cx="128" cy="128" r="76" stroke-width="22"/><circle cx="128" cy="128" r="20" fill="#fff" stroke="none"/>`
  ),
  arrow: cell(
    5,
    0,
    `<path d="M128 50L226 206H30Z" fill="#fff" stroke="none"/>`
  ),
  screw: cell(
    6,
    0,
    `<circle cx="128" cy="128" r="112" stroke-width="12"/><circle cx="128" cy="128" r="78" stroke-width="9"/><path d="M128 84V172M84 128H172" stroke-width="22"/>`
  ),
  hole: cell(
    7,
    0,
    `<circle cx="128" cy="128" r="80" fill="#fff" stroke="none"/>`
  ),
  l1: cell(0, 1, lettering("L1", 128, 128, 126, 18)),
  r1: cell(1, 1, lettering("R1", 128, 128, 126, 18)),
  l2: cell(2, 1, lettering("L2", 128, 128, 126, 18)),
  r2: cell(3, 1, lettering("R2", 128, 128, 126, 18)),
  speaker: cell(4, 1, speakerHoles, 512),
  ext: cell(6, 1, lettering("EXT", 128, 128, 90, 15)),
  headphones: cell(
    7,
    1,
    `<path stroke-width="18" d="M50 170V128A78 78 0 0 1 206 128V170"/><rect x="40" y="140" width="34" height="70" rx="12" fill="#fff"/><rect x="182" y="140" width="34" height="70" rx="12" fill="#fff"/>`
  ),
  share: cell(0, 2, lettering("SHARE", 256, 128, 104, 17), 512),
  options: cell(2, 2, lettering("OPTIONS", 256, 128, 74, 12), 512),
  label: cell(
    4,
    2,
    `<rect x="10" y="10" width="1004" height="236" rx="16" stroke-width="7"/><path stroke-width="7" d="M44 54H300M44 88H240M44 122H270M44 208H200"/><rect x="330" y="48" width="180" height="66" rx="8" stroke-width="7"/><circle cx="960" cy="80" r="26" stroke-width="7"/>${barcode}`,
    1024
  ),
} satisfies Record<string, Art>;

const UP: V3 = [0, 1, 0];
const AWAY: V3 = [0, 0, -1];
const BACK: V3 = [0, 0.1, -1];

const faceButton = (
  file: string,
  id: "cross" | "circle" | "square" | "triangle",
  x: number,
  z: number
): PartSpec => ({
  file,
  pivot: [x, 0.2, z],
  anchors: { [id]: { from: [x, 0.235, z], facing: UP } },
  decals: [
    {
      art: id,
      center: [x, 0.235, z],
      facing: UP,
      up: AWAY,
      size: [0.1, 0.1],
    },
  ],
});

const dpad = (file: string, id: string, x: number, z: number): PartSpec => ({
  file,
  pivot: [x, 0.19, z],
  anchors: { [id]: { from: [x, 0.23, z], facing: UP } },
});

const LEFT_STICK: V3 = [-0.329827, 0.133103, 0.118716];
const RIGHT_STICK: V3 = [0.329719, 0.133103, 0.119022];
const LEFT_TRIGGER: V3 = [-0.630008, -0.0907326, -0.379684];
const RIGHT_TRIGGER: V3 = [0.630458, -0.0907326, -0.379108];

const stick = (
  file: string,
  pivot: V3,
  click: string,
  id: string,
  side: number
): PartSpec => ({
  file,
  pivot,
  offset: pivot,
  anchors: {
    [click]: { from: add(pivot, [0, 0.18, 0]), facing: UP },
    [id]: { from: add(pivot, [0.098 * side, 0.19, 0.02]), facing: UP },
  },
});

const shoulder = (
  file: string,
  id: "l1" | "r1" | "l2" | "r2",
  pivot: V3,
  target: V3,
  local: boolean
): PartSpec => ({
  file,
  offset: local ? pivot : undefined,
  pivot,
  anchors: { [id]: { from: target, facing: BACK } },
  decals: [
    {
      art: id,
      center: target,
      facing: id.endsWith("1") ? [0, 0.45, -1] : [0, 0.1, -1],
      up: [0, -1, 0],
      size: [0.1, 0.1],
    },
  ],
});

const parts: Record<string, PartSpec> = {
  "shell-top": {
    file: "top_shell",
    crease: 55,
    decals: [
      ...(
        [
          [-0.455, -0.164, [1, 0, 0]],
          [-0.825, -0.164, [-1, 0, 0]],
          [-0.64, -0.362, [0, 0, -1]],
          [-0.64, 0.022, [0, 0, 1]],
        ] as [number, number, V3][]
      ).map(([x, z, up]): Decal => ({
        art: "arrow",
        center: [x, 0.209, z],
        facing: UP,
        up,
        size: [0.026, 0.026],
      })),
      {
        art: "speaker",
        center: [0, 0.193, 0.009],
        facing: [0, 1, 0.15],
        up: AWAY,
        size: [0.178, 0.089],
      },
      {
        art: "share",
        center: [-0.421, 0.172, -0.44],
        facing: [0, 0.75, -0.65],
        up: [0, -0.65, -0.75],
        size: [0.085, 0.0425],
      },
      {
        art: "options",
        center: [0.421, 0.172, -0.44],
        facing: [0, 0.75, -0.65],
        up: [0, -0.65, -0.75],
        size: [0.12, 0.06],
      },
    ],
  },
  "shell-bottom": {
    file: "bottom_shell",
    crease: 55,
    decals: [
      ...(
        [
          [-0.839, -0.479, 0.563],
          [-0.473, -0.192, -0.236],
          [0.471, -0.192, -0.235],
          [0.837, -0.479, 0.562],
        ] as V3[]
      ).map((center): Decal => ({
        art: "screw",
        center,
        facing: [0, -1, 0],
        up: AWAY,
        size: [0.062, 0.062],
      })),
      {
        art: "hole",
        center: [-0.358, -0.191, -0.311],
        facing: [0, -1, 0],
        up: AWAY,
        size: [0.024, 0.024],
      },
      {
        art: "label",
        center: [0, -0.181, 0.063],
        facing: [0, -1, 0.12],
        up: AWAY,
        size: [0.66, 0.165],
      },
      {
        art: "ext",
        center: [-0.04, 0.036, 0.267],
        facing: [0, 0.12, 1],
        up: UP,
        size: [0.052, 0.052],
      },
      {
        art: "headphones",
        center: [0.068, 0.036, 0.267],
        facing: [0, 0.12, 1],
        up: UP,
        size: [0.032, 0.032],
      },
    ],
  },
  ports: { file: "details" },
  triangle: faceButton("y_button", "triangle", 0.6405, -0.312),
  circle: faceButton("b_button", "circle", 0.789, -0.163),
  cross: faceButton("a_button", "cross", 0.6405, -0.0105),
  square: faceButton("x_button", "square", 0.4885, -0.163),
  dpadUp: dpad("dpad_up", "dpadUp", -0.64, -0.265),
  dpadDown: dpad("dpad_down", "dpadDown", -0.64, -0.062),
  dpadLeft: dpad("dpad_left", "dpadLeft", -0.742, -0.163),
  dpadRight: dpad("dpad_right", "dpadRight", -0.538, -0.163),
  share: {
    file: "back_button",
    pivot: [-0.421, 0.17, -0.365],
    anchors: { share: { from: [-0.421, 0.2, -0.365], facing: UP } },
  },
  options: {
    file: "start_button",
    pivot: [0.4215, 0.17, -0.365],
    anchors: { options: { from: [0.4215, 0.2, -0.365], facing: UP } },
  },
  ps: {
    file: "guide_button",
    pivot: [0, 0.145, 0.1275],
    anchors: { ps: { from: [0, 0.18, 0.1275], facing: UP } },
    decals: [
      {
        art: "ps",
        center: [0, 0.175, 0.1275],
        facing: [0, 1, 0.2],
        up: AWAY,
        size: [0.088, 0.088],
      },
    ],
  },
  touchpad: {
    file: "touchpad",
    pivot: [0, 0.19, -0.43],
    anchors: {
      touchpad: { from: [0.2, 0.2, -0.125], facing: UP },
      "touch-surface": { from: [-0.16, 0.2, -0.27], facing: UP },
    },
  },
  l1: shoulder(
    "left_bumper",
    "l1",
    [-0.63, 0.03, -0.43],
    [-0.63, 0.045, -0.54],
    false
  ),
  r1: shoulder(
    "right_bumper",
    "r1",
    [0.63, 0.03, -0.43],
    [0.63, 0.045, -0.54],
    false
  ),
  l2: shoulder("left_trigger", "l2", LEFT_TRIGGER, [-0.63, -0.18, -0.52], true),
  r2: shoulder(
    "right_trigger",
    "r2",
    RIGHT_TRIGGER,
    [0.63, -0.18, -0.52],
    true
  ),
  "stick-left": stick("left_stick", LEFT_STICK, "l3", "stick-left", -1),
  "stick-right": stick("right_stick", RIGHT_STICK, "r3", "stick-right", 1),
  lightbar: {
    file: "extra",
    light: true,
    pivot: [0, -0.08, -0.41],
    anchors: { lightbar: { from: [0, -0.07, -0.43], facing: [0, 0, -1] } },
  },
};

/** The v2 has a light strip at the top of the touchpad, missing in the model. */
const buildLightStrip = (touchpad: Mesh): Mesh => {
  const pad = new RayMesh([touchpad]);
  const columns = 48;
  const rows = [-0.4205, -0.4125, -0.4045];
  const half = 0.262;
  const mesh: Mesh = { positions: [], triangles: [] };
  for (const [row, z] of rows.entries()) {
    for (let i = 0; i <= columns; i += 1) {
      // Rounded ends: the outer rows are slightly shorter.
      const reach = row === 1 ? half : half - 0.006;
      const x = -reach + (2 * reach * i) / columns;
      const hit = pad.cast([x, 1, z], [0, -1, 0]);
      if (!hit) {
        throw new Error("The light strip left the touchpad");
      }
      mesh.positions.push([x, hit.point[1] + 0.0025, z]);
      if (row > 0 && i > 0) {
        const c = row * (columns + 1) + i;
        const a = c - columns - 1;
        mesh.triangles.push([a - 1, c - 1, a], [a, c - 1, c]);
      }
    }
  }
  return mesh;
};

export const dualshock4: ControllerBuild = {
  atlas: { art: ART, height: 1024, width: 2048 },
  copyright:
    "albertolicea00 and larf, CC BY 4.0. Modified; see ATTRIBUTION.txt",
  extras: (meshOf) => ({
    "light-strip": {
      crease: 60,
      light: true,
      mesh: buildLightStrip(meshOf("touchpad")),
      pivot: [0, 0.19, -0.4125],
    },
  }),
  parts,
};
