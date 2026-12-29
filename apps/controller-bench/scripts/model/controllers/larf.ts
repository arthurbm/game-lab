/**
 * Shared by the models from larf's 3D Controller Overlay: same file names, same
 * stick made of three files, meshes that move come centred on the origin.
 */
import { add } from "../geometry";
import type { V3 } from "../geometry";
import type { Decal } from "../print";
import type { PartSpec } from "../types";

export const LARF_COPYRIGHT =
  "Copyright (c) 2024 Larf, MIT License. Modified; see ATTRIBUTION.txt";

export const UP: V3 = [0, 1, 0];
export const AWAY: V3 = [0, 0, -1];
export const BACK: V3 = [0, 0.1, -1];

/** The same point on the other side of the controller. */
export const mirror = ([x, y, z]: V3): V3 => [-x, y, z];

/** A symbol seen from above. */
export const stamp = (art: string, center: V3, size: number): Decal => ({
  art,
  center,
  facing: UP,
  size: [size, size],
  up: AWAY,
});

/** A button pressed from above, touched at `top`. */
export const key = (
  file: string,
  id: string,
  top: V3,
  print?: { art: string; size: number }
): PartSpec => ({
  anchors: { [id]: { facing: UP, from: top } },
  decals: print ? [stamp(print.art, top, print.size)] : undefined,
  file,
  pivot: "middle",
  smooth: 1,
});

export const stick = (side: "left" | "right", pivot: V3): PartSpec => {
  const out = side === "left" ? -1 : 1;
  return {
    anchors: {
      [side === "left" ? "l3" : "r3"]: {
        facing: UP,
        from: add(pivot, [0, 0.2, 0]),
      },
      [`stick-${side}`]: {
        facing: UP,
        from: add(pivot, [0.093 * out, 0.2, 0.02]),
      },
    },
    file: [`${side}_stick`, `${side}_ring`, `${side}_cap`],
    offset: pivot,
    pivot,
    smooth: 1,
  };
};

type ShoulderId = "l1" | "r1" | "l2" | "r2";

/** Bumper or trigger, with its name printed where the finger rests. */
const shoulder = (
  file: string,
  id: ShoulderId,
  pivot: V3,
  touch: V3,
  facing: V3
): PartSpec => ({
  anchors: { [id]: { facing: BACK, from: touch } },
  decals: [
    { art: id, center: touch, facing, size: [0.1, 0.1], up: [0, -1, 0] },
  ],
  file,
  offset: pivot,
  pivot,
  smooth: 1,
});

/** Both bumpers and both triggers, from the measures of the left ones. */
export const shoulders = (left: {
  bumper: { pivot: V3; touch: V3 };
  trigger: { pivot: V3; touch: V3 };
}): Record<ShoulderId, PartSpec> => {
  const { bumper, trigger } = left;
  const above: V3 = [0, 0.3, -1];
  return {
    l1: shoulder("left_bumper", "l1", bumper.pivot, bumper.touch, above),
    r1: shoulder(
      "right_bumper",
      "r1",
      mirror(bumper.pivot),
      mirror(bumper.touch),
      above
    ),
    l2: shoulder("left_trigger", "l2", trigger.pivot, trigger.touch, BACK),
    r2: shoulder(
      "right_trigger",
      "r2",
      mirror(trigger.pivot),
      mirror(trigger.touch),
      BACK
    ),
  };
};
