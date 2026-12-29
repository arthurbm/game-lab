/**
 * Limits of the guided test. Sony publishes no table: the values start from the
 * DualShock 4's resolution (sticks and triggers have 8 bits, one step ≈ 0.008)
 * and from the slack games usually tolerate. Other controllers are measured
 * against the same limits, and their reports say so.
 */

// Clock

/** The source sends at least one frame every 100 ms. A longer jump than this is a
 *  transmission failure: test time does not run during it. */
export const MAX_FRAME_GAP_MS = 500;

// Rest

export const REST_MS = 3000;
/** Moving the controller restarts the measurement, up to this total. The last one
 *  runs to the end even with movement, so a button that fires by itself does not
 *  hold the test up. */
export const REST_LIMIT_MS = 10_000;
/** A stick beyond this at rest is a hand, not drift. */
export const REST_HAND_DEFLECTION = 0.5;

// Buttons

export const ASKS_PER_BUTTON = 3;
export const ASK_MS = 5000;
/** A finger takes more than 60 ms to release and press again. A bad contact
 *  bounces within a few ms. */
export const BOUNCE_MS = 40;
/** Everything released for this long before asking again. Longer than BOUNCE_MS, so
 *  a bounce on release does not count as an answer to the next request. */
export const RELEASE_SETTLE_MS = 150;
/** Longest wait for a release. After this, a stuck button is no longer waited for. */
export const RELEASE_LIMIT_MS = 5000;

// Triggers, sticks and touchpad

/** With no movement within this time, the input does not respond. */
export const START_LIMIT_MS = 8000;
/** Movement smaller than this is wavering, not use. */
export const MOVEMENT_MIN = 0.1;

export const TRIGGER_LIMIT_MS = 15_000;
/** Fully pressed: below this a racing game does not reach full throttle. */
export const TRIGGER_FULL_MIN = 0.95;
/** Released: above this a game may already read a light touch. */
export const TRIGGER_REST_MAX = 0.05;

export const STICK_LIMIT_MS = 20_000;
/** Slack around the center. Common dead zones start near 0.12: a larger offset
 *  becomes movement on screen by itself. */
export const STICK_CENTER_MAX = 0.12;
/** Half the variation at rest. One or two steps is normal, five is not. */
export const STICK_NOISE_MAX = 0.04;
/** Range in the four directions. A healthy controller reaches 1.0. */
export const STICK_RANGE_MIN = 0.92;
/** The circle is split into sectors, each visited near the edge. */
export const STICK_SECTORS = 16;
export const STICK_EDGE_RADIUS = 0.85;
export const STICK_LAPS = 2;

export const TOUCHPAD_LIMIT_MS = 30_000;
/** Nearly square cells, as wide as a finger. */
export const TOUCHPAD_COLUMNS = 12;
export const TOUCHPAD_ROWS = 6;
/** Corners are hard to reach, so full coverage is not required. */
export const TOUCHPAD_COVERAGE_MIN = 0.85;
