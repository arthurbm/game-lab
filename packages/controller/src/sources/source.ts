import type { Stream } from "effect";

import type { SourceId, StreamEvent } from "../contract";

/** Both motors, each from 0 to 1. */
export interface RumbleStrength {
  strong: number;
  weak: number;
}

/** The vibration motors of the controller being read. */
export interface Rumbler {
  start: (strength: RumbleStrength, durationMs: number) => Promise<unknown>;
  stop: () => Promise<unknown>;
}

/**
 * One way of reading a controller.
 *
 * Running `events` opens whatever the source needs, and interrupting it closes
 * everything again. The stream lives through unplugging and plugging back in,
 * and says "connected" only once there is something to read.
 */
export interface ControllerSource {
  id: SourceId;
  events: Stream.Stream<StreamEvent>;
  /** null when the controller being read cannot vibrate. */
  rumbler?: () => Rumbler | null;
}
