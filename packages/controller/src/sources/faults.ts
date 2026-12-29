/** Made-up defects for a simulated controller. Pure, shared by both simulators. */

import type { ButtonId, Vec2 } from "../contract";

export const SIMULATED_FAULTS = [
  "none",
  "dead-ps-button",
  "stick-drift",
  "sticky-trigger",
  "bouncing-button",
] as const;
export type SimulatedFault = (typeof SIMULATED_FAULTS)[number];

export const isSimulatedFault = (
  value: string | undefined
): value is SimulatedFault =>
  SIMULATED_FAULTS.some((candidate) => candidate === value);

/** Where the left stick rests with "stick-drift": about 18% off center. */
export const DRIFT: Readonly<Vec2> = { x: 0.15, y: -0.1 };
/** What R2 still reads when released with "sticky-trigger". */
export const STUCK_TRIGGER = 0.14;
/** The button that bounces with "bouncing-button". */
export const BOUNCING_BUTTON: ButtonId = "cross";

/**
 * A worn sensor misplaces the center, but the rim still stops the stick: the
 * error fades out as the stick gets there.
 */
export const leftStickReading = (hand: Vec2, fault: SimulatedFault): Vec2 => {
  if (fault !== "stick-drift") {
    return hand;
  }
  const free = Math.max(0, 1 - Math.hypot(hand.x, hand.y));
  return { x: hand.x + DRIFT.x * free, y: hand.y + DRIFT.y * free };
};

export const r2Reading = (finger: number, fault: SimulatedFault): number =>
  fault === "sticky-trigger" ? Math.max(finger, STUCK_TRIGGER) : finger;

export const isDead = (button: ButtonId, fault: SimulatedFault) =>
  fault === "dead-ps-button" && button === "ps";

export const bounces = (button: ButtonId, fault: SimulatedFault) =>
  fault === "bouncing-button" && button === BOUNCING_BUTTON;
