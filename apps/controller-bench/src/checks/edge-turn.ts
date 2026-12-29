/** Follows a stick around its edge: how far it goes, and the shape it draws. Pure. */

import type { Vec2 } from "@lab/controller/contract";

import type { StickResult } from "@/diagnosis/contract";
import { emptyRange } from "@/diagnosis/results";
import {
  MOVEMENT_MIN,
  STICK_EDGE_RADIUS,
  STICK_SECTORS,
} from "@/diagnosis/thresholds";

/** Finer than the guided test: this one is drawn. */
export const OUTLINE_SECTORS = 24;
/** Past this distance a stick is being turned, even if it never gets to the edge. */
const TURNING_RADIUS = 0.5;

export interface EdgeTurn {
  start: Vec2 | null;
  moved: boolean;
  range: StickResult["range"];
  /** The farthest reading in each direction, from the right, clockwise. */
  outline: readonly number[];
  /** Sectors the stick went through, near the edge or short of it. */
  visited: ReadonlySet<number>;
}

export const startTurn = (): EdgeTurn => ({
  moved: false,
  outline: Array.from({ length: OUTLINE_SECTORS }, () => 0),
  range: emptyRange(),
  start: null,
  visited: new Set(),
});

/** 0 to 1, clockwise from the right, because positive y is down. */
const turnOf = ({ x, y }: Vec2) => (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1;

const add = (set: ReadonlySet<number>, value: number) =>
  set.has(value) ? set : new Set([...set, value]);

export const followTurn = (turn: EdgeTurn, stick: Vec2): EdgeTurn => {
  const start = turn.start ?? stick;
  const moved =
    turn.moved ||
    Math.hypot(stick.x - start.x, stick.y - start.y) >= MOVEMENT_MIN;
  if (!moved) {
    // Resting off center is not range.
    return turn.start ? turn : { ...turn, start };
  }
  const radius = Math.hypot(stick.x, stick.y);
  const at = turnOf(stick);
  const point = Math.round(at * OUTLINE_SECTORS) % OUTLINE_SECTORS;
  const sector = Math.floor(at * STICK_SECTORS) % STICK_SECTORS;
  const { outline, range, visited } = turn;
  return {
    moved,
    outline:
      radius > outline[point]
        ? outline.map((far, index) => (index === point ? radius : far))
        : outline,
    range: {
      maxX: Math.max(range.maxX, stick.x),
      maxY: Math.max(range.maxY, stick.y),
      minX: Math.min(range.minX, stick.x),
      minY: Math.min(range.minY, stick.y),
    },
    start,
    visited: radius >= TURNING_RADIUS ? add(visited, sector) : visited,
  };
};

/** 0 to 1: how much of the edge has been reached. */
export const edgeProgress = ({ outline }: EdgeTurn) =>
  outline.filter((radius) => radius >= STICK_EDGE_RADIUS).length /
  outline.length;

/** It went all the way around, near the edge or short of it. */
export const isFullTurn = ({ visited }: Pick<EdgeTurn, "visited">) =>
  visited.size === STICK_SECTORS;

/** The outline as SVG points. Directions nobody visited are bridged. */
export const outlinePoints = (
  outline: readonly number[],
  scale: number
): string =>
  outline
    .flatMap((radius, index) => {
      if (radius === 0) {
        return [];
      }
      const angle = (index / outline.length) * 2 * Math.PI;
      const [x, y] = [Math.cos(angle), Math.sin(angle)];
      return [
        `${(x * radius * scale).toFixed(1)},${(y * radius * scale).toFixed(1)}`,
      ];
    })
    .join(" ");
