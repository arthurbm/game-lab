/** Makes the controller vibrate, briefly, because the visitor asked for it. */

import { Data, Effect, Fiber } from "effect";

import { activeRumbler } from "./browser-manager";
import type { Rumbler, RumbleStrength } from "./sources/source";
import { clamp } from "./units";

export const MAX_RUMBLE_MS = 1000;

export interface RumbleRequest extends RumbleStrength {
  /** Anything above one second is cut to one second. */
  durationMs: number;
}

export type RumbleResult =
  /** It vibrated, to the end or until stopped. */
  | "done"
  /** No controller, or one that cannot vibrate from here. */
  | "unavailable"
  /** Not called from a click, a key or a tap. */
  | "not-allowed"
  | "failed";

class RumbleFailure extends Data.TaggedError("RumbleFailure")<{
  cause: unknown;
}> {}

const attempt = (run: () => Promise<unknown>) =>
  Effect.tryPromise({
    catch: (cause) => new RumbleFailure({ cause }),
    try: run,
  });

/** Vibrates and always stops, even when interrupted halfway. */
export const rumbleOnce = (
  rumbler: Rumbler,
  { strong, weak, durationMs }: RumbleRequest
): Effect.Effect<void, RumbleFailure> => {
  const duration = clamp(durationMs, 0, MAX_RUMBLE_MS);
  const strength = { strong: clamp(strong, 0, 1), weak: clamp(weak, 0, 1) };
  // A gamepad answers when the effect is over, a HID device right away. Either
  // way only the clock ends this, and a failure ends it early.
  const vibrate = attempt(() => rumbler.start(strength, duration)).pipe(
    Effect.andThen(Effect.never)
  );
  return Effect.raceFirst(vibrate, Effect.sleep(duration)).pipe(
    Effect.ensuring(Effect.ignore(attempt(() => rumbler.stop())))
  );
};

let current: Fiber.Fiber<void, RumbleFailure> | null = null;

export const stopRumble = async (): Promise<void> => {
  const running = current;
  current = null;
  if (running) {
    await Effect.runPromise(Fiber.interrupt(running));
  }
};

const isUserAction = () => navigator.userActivation?.isActive ?? true;

/**
 * Call it only from something the visitor did. A new request replaces the one
 * in progress.
 */
export const rumble = async (request: RumbleRequest): Promise<RumbleResult> => {
  if (!isUserAction()) {
    return "not-allowed";
  }
  const rumbler = activeRumbler();
  if (!rumbler) {
    return "unavailable";
  }
  await stopRumble();
  const fiber = Effect.runFork(rumbleOnce(rumbler, request));
  current = fiber;
  // Leaving the page would leave the motors on.
  const leave = () => {
    void stopRumble();
  };
  addEventListener("pagehide", leave, { once: true });
  const exit = await Effect.runPromise(Fiber.await(fiber));
  removeEventListener("pagehide", leave);
  if (current === fiber) {
    current = null;
  }
  // Interrupted means stopped on purpose, which is fine.
  const failed =
    exit._tag === "Failure" &&
    exit.cause.reasons.some((reason) => reason._tag === "Fail");
  return failed ? "failed" : "done";
};
