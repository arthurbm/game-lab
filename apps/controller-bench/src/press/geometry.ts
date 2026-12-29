/**
 * The curves of the engraving. Pure and free of randomness: the same numbers
 * always give the same line. Every input is clamped first, because an imported
 * report may carry any number.
 */

import type { Vec2 } from "@lab/controller/contract";

import type { Direction } from "@/diagnosis/results";

const TURN = 2 * Math.PI;

export const clamp = (value: number, min = 0, max = 1): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

const round = (value: number) => Math.round(value * 10) / 10;
const pair = ({ x, y }: Vec2) => `${round(x)} ${round(y)}`;
const middle = (a: Vec2, b: Vec2): Vec2 => ({
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
});

/** A smooth closed line that never leaves the outline of its points. */
export const closedPath = (points: Vec2[]): string => {
  const last = points.at(-1);
  if (!last) {
    return "";
  }
  const parts = [`M${pair(middle(last, points[0]))}`];
  for (const [i, point] of points.entries()) {
    const next = points[(i + 1) % points.length];
    parts.push(`Q${pair(point)} ${pair(middle(point, next))}`);
  }
  return `${parts.join("")}Z`;
};

export const openPath = (points: Vec2[]): string =>
  points.map((point, i) => `${i === 0 ? "M" : "L"}${pair(point)}`).join("");

export const circlePath = (center: Vec2, radius: number): string => {
  const r = round(radius);
  const across = round(radius * 2);
  return `M${round(center.x - radius)} ${round(center.y)}a${r} ${r} 0 1 0 ${across} 0a${r} ${r} 0 1 0 ${-across} 0Z`;
};

/** A stable number from a text, so a controller always gets the same pattern. */
export const hash = (text: string): number => {
  let value = 7;
  for (const character of text) {
    value = (value * 31 + (character.codePointAt(0) ?? 0)) % 1_000_003;
  }
  return value;
};

/** What the identity of the controller decides. Its measurements decide the rest. */
export interface Design {
  /** Waves on the outer band of the rosettes. */
  lobes: number;
  /** Slower swell over those waves. */
  swell: number;
  /** Waves on the middle band. */
  weave: number;
  /** Crossings along a trigger's braid. */
  braid: number;
  /** Where the background waves start. */
  phase: number;
}

export const designFor = (identity: string): Design => {
  const seed = hash(identity);
  return {
    braid: 2.5 + (seed % 4) / 2,
    lobes: 10 + (seed % 11),
    phase: ((seed % 97) / 97) * TURN,
    swell: 2 + (seed % 4),
    weave: 7 + (seed % 7),
  };
};

// Rosettes

export type Reach = Record<Direction, number>;

/**
 * How far the edge is at an angle, from 0 to 1: a quarter of an ellipse between
 * each two directions, so the outline touches the four measured values.
 */
export const reachAt = (reach: Reach, angle: number): number => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const across = clamp(cos >= 0 ? reach.right : reach.left, 0.04);
  const along = clamp(sin >= 0 ? reach.down : reach.up, 0.04);
  return (across * along) / Math.hypot(along * cos, across * sin);
};

export interface RosetteInput {
  reach: Reach;
  rest: Vec2 & { noise: number };
}

export interface RosetteBands {
  outer: string;
  middle: string;
  core: string;
}

/** Rest cannot be farther than the edge. */
const boundedRest = ({ x, y }: Vec2): Vec2 => {
  const bounded = { x: clamp(x, -1), y: clamp(y, -1) };
  const length = Math.hypot(bounded.x, bounded.y);
  return length > 1
    ? { x: bounded.x / length, y: bounded.y / length }
    : bounded;
};

interface Band {
  curves: number;
  /** Middle and half height of the band, from 0 (center) to 1 (edge). */
  level: number;
  height: number;
  waves: number;
  swell: number;
  /** Turns the band against the ones around it. */
  turn: number;
}

/** Trembling at rest, in waves too tight to be taken for the pattern. */
const TREMOR_WAVES = 53;

const bandPath = (
  band: Band,
  input: RosetteInput,
  center: Vec2,
  radius: number
): string => {
  const rest = boundedRest(input.rest);
  // Up to two converter steps is every healthy stick: it draws clean lines.
  const tremor = clamp(input.rest.noise - 0.016, 0, 0.25) * 0.9;
  const count = tremor > 0 ? TREMOR_WAVES * 4 : Math.max(96, band.waves * 9);
  const curves = Array.from({ length: band.curves }, (_, curve) => {
    const shift = (curve / band.curves) * TURN;
    const points = Array.from({ length: count }, (__, i): Vec2 => {
      const angle = (i / count) * TURN;
      const swell = 0.8 + 0.2 * Math.cos(band.swell * angle);
      const wave = Math.cos(band.waves * angle + shift + band.turn);
      const shake =
        tremor * (1 - band.level) * Math.sin(TREMOR_WAVES * angle + shift * 3);
      const level = clamp(
        band.level + band.height * swell * wave + shake,
        0.02
      );
      const distance = level * reachAt(input.reach, angle);
      // The center sits where the stick rests and the edge where it stops.
      return {
        x:
          center.x +
          radius * (rest.x * (1 - level) + Math.cos(angle) * distance),
        y:
          center.y +
          radius * (rest.y * (1 - level) + Math.sin(angle) * distance),
      };
    });
    return closedPath(points);
  });
  return curves.join("");
};

/** 0 to 7: the direction the stick leans to at rest. 0 when it does not lean. */
export const leanOf = ({ x, y }: Vec2): number => {
  if (!(Math.hypot(x, y) > 0.004)) {
    return 0;
  }
  return Math.round((Math.atan2(y, x) / TURN + 1) * 8) % 8;
};

export const rosette = (
  input: RosetteInput,
  design: Design,
  center: Vec2,
  radius: number
): RosetteBands => {
  const rest = boundedRest(input.rest);
  const petals = 5 + leanOf(rest);
  const turn = (rest.x - rest.y) * 9;
  const draw = (band: Band) => bandPath(band, input, center, radius);
  return {
    core: draw({
      curves: 9,
      height: 0.2,
      level: 0.27,
      swell: 0,
      turn: turn * 2,
      waves: petals,
    }),
    middle: draw({
      curves: 12,
      height: 0.15,
      level: 0.61,
      swell: petals,
      turn,
      waves: design.weave,
    }),
    outer: draw({
      curves: 14,
      height: 0.13,
      level: 0.87,
      swell: design.swell,
      turn: 0,
      waves: design.lobes,
    }),
  };
};

// Trigger braids

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TravelInput {
  rest: number;
  max: number;
}

export const travelOf = ({ rest, max }: TravelInput) => {
  const from = clamp(rest);
  return { from, to: Math.max(from, clamp(max)) };
};

/** Half the braid's height at a point of the travel, both from 0 to 1. */
export const braidHeight = (at: number): number => 0.07 + 0.93 * at ** 1.3;

/** More travel, more threads. */
export const threadsFor = (input: TravelInput): number => {
  const { from, to } = travelOf(input);
  return 3 + Math.round((to - from) * 19);
};

/**
 * The braid runs from where the trigger rests to where it stops. The rest of
 * the box stays blank. `mirrored` starts on the right.
 */
export const braid = (
  input: TravelInput,
  design: Design,
  box: Box,
  mirrored = false
): string => {
  const { from, to } = travelOf(input);
  if (to <= from) {
    return "";
  }
  const threads = threadsFor(input);
  const count = 150;
  const half = box.height / 2;
  return Array.from({ length: threads }, (_, thread) => {
    const shift = (thread / threads) * TURN;
    return openPath(
      Array.from({ length: count + 1 }, (__, i): Vec2 => {
        const at = from + ((to - from) * i) / count;
        const across = mirrored ? 1 - at : at;
        // The slow swell ties the threads into knots. It never exceeds 1.
        const knot = 0.72 + 0.28 * Math.cos(design.braid * 2 * TURN * at);
        const wave = Math.sin(design.braid * TURN * at + shift) * knot;
        return {
          x: box.x + across * box.width,
          y: box.y + half + half * braidHeight(at) * wave,
        };
      })
    );
  }).join("");
};

// Ink wash

const WASH_LINES = 22;
/** How far a brush stroke may stop short of the measured edge, in units. */
const RAGGED = 7;

/** The ink covers the measured share from the left. The rest stays blank. */
export const wash = (
  coverage: number,
  design: Design,
  box: Box
): { lines: string; fill: string } => {
  const covered = clamp(coverage) * box.width;
  if (covered === 0) {
    return { fill: "", lines: "" };
  }
  const dry = clamp(coverage) < 1;
  const edgeAt = (row: number) =>
    dry
      ? Math.max(0, covered - RAGGED * (1 + Math.sin(row * 2.3 + design.phase)))
      : covered;
  const gap = box.height / WASH_LINES;
  const steps = Math.max(2, Math.ceil(covered / 10));
  const lines = Array.from({ length: WASH_LINES }, (_, row) => {
    const middleY = box.y + (row + 0.5) * gap;
    const end = edgeAt(row);
    return openPath(
      Array.from({ length: steps + 1 }, (__, i): Vec2 => {
        const along = (end * i) / steps;
        const wave =
          Math.sin(along / 31 + design.phase + row * 0.35) * 0.6 +
          Math.sin(along / 83 + row * 0.2) * 0.4;
        return { x: box.x + along, y: middleY + wave * gap * 0.5 };
      })
    );
  }).join("");
  const edge = Array.from({ length: WASH_LINES }, (_, row) => ({
    x: box.x + edgeAt(row),
    y: box.y + (row + 0.5) * gap,
  }));
  const fill = `${openPath([
    { x: box.x, y: box.y },
    { x: box.x + edgeAt(0), y: box.y },
    ...edge,
    { x: box.x + edgeAt(WASH_LINES - 1), y: box.y + box.height },
    { x: box.x, y: box.y + box.height },
  ])}Z`;
  return { fill, lines };
};

// Background and hatching

/** Fine waves behind the rosettes, set only by the controller's identity. */
export const background = (design: Design, box: Box): string => {
  const lines = 34;
  const count = 96;
  const gap = box.height / lines;
  return Array.from({ length: lines }, (_, line) => {
    const slope = (line / lines - 0.5) * 3;
    return openPath(
      Array.from({ length: count + 1 }, (__, i): Vec2 => {
        const at = i / count;
        const wave = Math.sin(
          at * TURN * (design.weave / 2) + design.phase + slope
        );
        const y = box.y + (line + 0.5) * gap + wave * gap * 2.4;
        return {
          x: box.x + at * box.width,
          y: clamp(y, box.y, box.y + box.height),
        };
      })
    );
  }).join("");
};

/** Diagonal lines cut at the edge of the box: "not tested". */
export const hatchBox = (box: Box, gap = 11): string => {
  const { x, y, width, height } = box;
  const lines: string[] = [];
  for (let at = gap; at < width + height; at += gap) {
    const start = {
      x: x + Math.min(at, width),
      y: y + Math.max(0, at - width),
    };
    const end = {
      x: x + Math.max(0, at - height),
      y: y + Math.min(at, height),
    };
    lines.push(openPath([start, end]));
  }
  return lines.join("");
};

/** The same hatching cut at a circle. */
export const hatchCircle = (center: Vec2, radius: number, gap = 11): string => {
  const lines: string[] = [];
  for (let at = -radius + gap / 2; at < radius; at += gap) {
    const half = Math.sqrt(radius ** 2 - at ** 2);
    const middleX = center.x + at * Math.SQRT1_2;
    const middleY = center.y + at * Math.SQRT1_2;
    lines.push(
      openPath([
        { x: middleX + half * Math.SQRT1_2, y: middleY - half * Math.SQRT1_2 },
        { x: middleX - half * Math.SQRT1_2, y: middleY + half * Math.SQRT1_2 },
      ])
    );
  }
  return lines.join("");
};
