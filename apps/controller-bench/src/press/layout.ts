/** Where everything sits on the sheet, in the units of its viewBox. */

import type {
  ButtonId,
  StickId,
  TriggerId,
  Vec2,
} from "@lab/controller/contract";

import type { Step } from "@/diagnosis/contract";
import { PARTS } from "@/lib/parts";

import type { Box } from "./geometry";

export const SHEET: Box = { height: 1300, width: 1000, x: 0, y: 0 };
/** Paper and rails around the sheet while it is on the press. */
export const BED: Box = { height: 1420, width: 1160, x: -80, y: -60 };

export const FRAME: Box = { height: 1196, width: 772, x: 114, y: 52 };

export const HOLE_RADIUS = 11.5;
export const HOLES = 3;
const HOLE_GAP = 34;
const TRIO_GAP = 122;
const STRIP_TOP = 128;
const STRIPS = { left: 56, right: 944 };

/** One strip per side of the controller, each closed by a button of the middle. */
const SIDES: Record<"left" | "right", ButtonId[]> = {
  left: [
    ...PARTS.filter(({ side }) => side === "left").map(({ button }) => button),
    "touchpad",
  ],
  right: [
    ...PARTS.filter(({ side }) => side === "right").map(({ button }) => button),
    "ps",
  ],
};

export interface Trio {
  side: "left" | "right";
  holes: Vec2[];
  box: Box;
}

const trio = (button: ButtonId): Trio => {
  const side = SIDES.left.includes(button) ? "left" : "right";
  const x = STRIPS[side];
  const top = STRIP_TOP + SIDES[side].indexOf(button) * TRIO_GAP;
  return {
    box: {
      height: HOLE_GAP * HOLES,
      width: 34,
      x: x - 17,
      y: top - HOLE_GAP / 2,
    },
    holes: Array.from({ length: HOLES }, (_, i) => ({
      x,
      y: top + i * HOLE_GAP,
    })),
    side,
  };
};

export const TRIOS = Object.fromEntries(
  [...SIDES.left, ...SIDES.right].map((button) => [button, trio(button)])
) as Record<ButtonId, Trio>;

export const ROSETTE_RADIUS = 172;
export const ROSETTES: Record<StickId, Vec2> = {
  left: { x: 312, y: 448 },
  right: { x: 688, y: 448 },
};
export const BACKGROUND: Box = { height: 372, width: 740, x: 130, y: 252 };

export const WASH: Box = { height: 158, width: 740, x: 130, y: 690 };

export const BRAIDS: Record<TriggerId, Box> = {
  l2: { height: 132, width: 352, x: 130, y: 906 },
  r2: { height: 132, width: 352, x: 518, y: 906 },
};

export const FOOTER_TOP = 1096;

/** What the press works on in this step: the tool stops at its middle. */
export const workArea = (step: Step): Box => {
  switch (step.kind) {
    case "rest": {
      return SHEET;
    }
    case "button": {
      return TRIOS[step.button].box;
    }
    case "trigger": {
      return BRAIDS[step.trigger];
    }
    case "stick": {
      const { x, y } = ROSETTES[step.stick];
      return {
        height: ROSETTE_RADIUS * 2,
        width: ROSETTE_RADIUS * 2,
        x: x - ROSETTE_RADIUS,
        y: y - ROSETTE_RADIUS,
      };
    }
    case "touchpad": {
      return WASH;
    }
    default: {
      return step satisfies never;
    }
  }
};

/** Room around the work area, so the player sees where on the sheet it is. */
const CLOSE_UP = { height: 540, width: 620 };

const within = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** What the camera shows in this step. */
export const cameraFor = (step: Step): Box => {
  if (step.kind === "rest") {
    return BED;
  }
  const area = workArea(step);
  const width = Math.max(CLOSE_UP.width, area.width + 90);
  const height = Math.max(CLOSE_UP.height, area.height + 130);
  const centerX = area.x + area.width / 2;
  const centerY = area.y + area.height / 2;
  return {
    height,
    width,
    x: within(centerX - width / 2, BED.x, BED.x + BED.width - width),
    y: within(centerY - height / 2, BED.y, BED.y + BED.height - height),
  };
};
