/**
 * How evenly readings reach the browser. Pure.
 *
 * These are arrival times as this page observed them: the operating system, the
 * browser and a busy page all add their own delay. They say whether the signal
 * is steady, not the controller's true polling rate.
 *
 * With the "gamepad" source the browser shows at most one reading per screen
 * frame, and none while nothing on the controller moves. Judge it only while a
 * stick is turning.
 */

export interface SignalStability {
  /** Readings that arrived within the window. */
  readings: number;
  medianIntervalMs: number;
  /** Readings that reached the page per second. */
  readingsPerSecond: number;
  /** How far a typical interval is from the median. Gaps do not count here. */
  jitterMs: number;
  /** Includes the silence since the last reading, when `now` is given. */
  longestGapMs: number;
  /** Intervals long enough to notice as a stutter or a drop. */
  gaps: number;
}

export interface SignalOptions {
  /** Only readings this recent count. Default: 5 seconds. */
  windowMs?: number;
  /** End of the window, on the readings' clock. Default: the last reading. */
  now?: number;
}

export const SIGNAL_WINDOW_MS = 5000;
/** A gap is this many times the usual interval... */
const GAP_FACTOR = 3;
/** ...and at least this long: the browser itself often delays a few ms. */
const GAP_MIN_MS = 25;

const median = (values: readonly number[]): number => {
  // Typed arrays sort by number, not by text.
  const sorted = Float64Array.from(values);
  sorted.sort();
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};

/** null until there are three readings: one interval has no spread. */
export const analyzeSignal = (
  arrivals: readonly number[],
  {
    windowMs = SIGNAL_WINDOW_MS,
    now = arrivals.at(-1) ?? 0,
  }: SignalOptions = {}
): SignalStability | null => {
  const recent = arrivals.filter((t) => t >= now - windowMs && t <= now);
  const intervals = recent.slice(1).map((t, index) => t - recent[index]);
  if (intervals.length < 2) {
    return null;
  }

  const medianIntervalMs = median(intervals);
  const limit = Math.max(medianIntervalMs * GAP_FACTOR, GAP_MIN_MS);
  const steady = intervals.filter((interval) => interval <= limit);
  const deviations = steady.map((value) => Math.abs(value - medianIntervalMs));
  const silence = now - (recent.at(-1) ?? now);
  const span = now - recent[0];
  return {
    gaps: intervals.length - steady.length + (silence > limit ? 1 : 0),
    jitterMs:
      deviations.reduce((sum, value) => sum + value, 0) / deviations.length,
    longestGapMs: Math.max(silence, ...intervals),
    medianIntervalMs,
    readings: recent.length,
    readingsPerSecond: span > 0 ? (intervals.length * 1000) / span : 0,
  };
};

/** Adds a frame's `samples` and drops what left the window. */
export const keepRecent = (
  arrivals: readonly number[],
  samples: readonly number[],
  windowMs: number = SIGNAL_WINDOW_MS
): number[] => {
  const all = [...arrivals, ...samples];
  const newest = all.at(-1) ?? 0;
  // Another source may use another clock: times ahead of the newest are stale.
  return all.filter((t) => t >= newest - windowMs && t <= newest);
};
