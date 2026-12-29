import type { ButtonId, Vec3 } from "./contract";
import { BUTTONS } from "./contract";

/** 0..255 centered on 128, to -1..1. */
export const stickValue = (raw: number) =>
  (raw - 128) / (raw < 128 ? 128 : 127);

export const round = (value: number, digits: number) => {
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
};

export const roundVec = (v: Vec3, digits: number): Vec3 => ({
  x: round(v.x, digits),
  y: round(v.y, digits),
  z: round(v.z, digits),
});

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Adds to `presses` every button that went down between two readings. With no
 * previous reading nothing is counted: a button already held when reading
 * starts has not gone down since.
 */
export const countPresses = (
  presses: Record<ButtonId, number>,
  previous: Record<ButtonId, boolean> | null,
  current: Record<ButtonId, boolean>
): void => {
  if (!previous) {
    return;
  }
  for (const button of BUTTONS) {
    if (current[button] && !previous[button]) {
      presses[button] += 1;
    }
  }
};
