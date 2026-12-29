/**
 * Any controller the browser itself supports, through the Gamepad API. Works
 * without asking for permission, but the browser only shows a controller after
 * one of its buttons is pressed, and there is no motion, battery or touchpad
 * surface.
 */

import { Effect, Queue, Stream } from "effect";

import { BUTTONS, emptyFrame } from "../contract";
import type {
  ButtonId,
  Capabilities,
  ControllerFrame,
  ControllerInfo,
  StreamEvent,
} from "../contract";
import { clamp, countPresses, round } from "../units";
import {
  STANDARD_BUTTONS,
  TOUCHPAD_INDEX,
  gamepadCapabilities,
  identifyGamepad,
} from "./gamepad-mapping";
import type { ControllerSource, Rumbler } from "./source";

/** The parts of the browser's Gamepad that we read. */
export type GamepadLike = Pick<
  Gamepad,
  "axes" | "connected" | "id" | "index" | "mapping" | "timestamp"
> & {
  buttons: readonly Pick<GamepadButton, "pressed" | "value">[];
  vibrationActuator?: Gamepad["vibrationActuator"] | null;
};

interface Seen {
  pressed: boolean[];
  timestamp: number;
}

const keyOf = (pad: GamepadLike) => `${pad.index}:${pad.id}`;
const isStandard = (pad: GamepadLike) => pad.mapping === "standard";

const infoOf = (pad: GamepadLike): ControllerInfo => {
  const identity = identifyGamepad(pad.id);
  return {
    battery: null,
    capabilities: gamepadCapabilities(identity, {
      axisCount: pad.axes.length,
      buttonCount: pad.buttons.length,
      canRumble: Boolean(pad.vibrationActuator),
      standard: isStandard(pad),
    }),
    // The Gamepad API does not say how the controller is connected.
    connection: "unknown",
    firmwareVersion: null,
    hardwareVersion: null,
    model: identity.model,
    ...(identity.guessed && { modelGuessed: true }),
    name: identity.name,
    source: "gamepad",
  };
};

/** Turns successive polls into events. Pure apart from its own memory. */
export class GamepadReader {
  private readonly seen = new Map<string, Seen>();
  private readonly presses = emptyFrame().presses;
  private active: string | null = null;
  private capabilities: Capabilities | null = null;
  private held: Record<ButtonId, boolean> | null = null;
  private announced = false;

  /** The controller being read, out of the ones in this poll. */
  current(pads: readonly (GamepadLike | null)[]): GamepadLike | null {
    return pads.find((pad) => pad && keyOf(pad) === this.active) ?? null;
  }

  poll(pads: readonly (GamepadLike | null)[], now: number): StreamEvent[] {
    const present = pads.filter(
      (pad): pad is GamepadLike => pad?.connected === true
    );
    const previous = this.current(present);
    let chosen = previous;
    let samples: number[] = [];

    for (const pad of present) {
      const key = keyOf(pad);
      const before = this.seen.get(key);
      const pressed = pad.buttons.map((button) => button.pressed);
      if (pressed.some((down, index) => down && !before?.pressed[index])) {
        chosen = pad;
      }
      if (key === this.active && before && pad.timestamp > before.timestamp) {
        samples = [pad.timestamp];
      }
      this.seen.set(key, { pressed, timestamp: pad.timestamp });
    }
    const keys = new Set(present.map(keyOf));
    for (const key of this.seen.keys()) {
      if (!keys.has(key)) {
        this.seen.delete(key);
      }
    }

    chosen ??= present.find(isStandard) ?? present[0] ?? null;
    if (!chosen) {
      return this.lost();
    }
    const events: StreamEvent[] = [];
    if (chosen !== previous) {
      const info = infoOf(chosen);
      this.active = keyOf(chosen);
      this.capabilities = info.capabilities;
      this.held = null;
      samples = [];
      events.push({ info, type: "connected" });
    }
    this.announced = true;
    events.push({ frame: this.read(chosen, now, samples), type: "frame" });
    return events;
  }

  private lost(): StreamEvent[] {
    const wasReading = this.active !== null;
    this.active = null;
    this.capabilities = null;
    this.held = null;
    if (!wasReading && this.announced) {
      return [];
    }
    this.announced = true;
    return [
      { reason: wasReading ? "unplugged" : "not-found", type: "disconnected" },
    ];
  }

  private read(
    pad: GamepadLike,
    now: number,
    samples: number[]
  ): ControllerFrame {
    const frame = emptyFrame();
    const axis = (index: number) =>
      round(clamp(pad.axes[index] ?? 0, -1, 1), 4);
    const sticks = this.capabilities?.sticks ?? [];
    if (sticks.includes("left")) {
      frame.sticks.left = { x: axis(0), y: axis(1) };
    }
    if (sticks.includes("right")) {
      frame.sticks.right = { x: axis(2), y: axis(3) };
    }
    for (const button of this.capabilities?.buttons ?? []) {
      const index =
        button === "touchpad"
          ? TOUCHPAD_INDEX
          : STANDARD_BUTTONS.indexOf(button);
      frame.buttons[button] = pad.buttons[index]?.pressed ?? false;
    }
    if (isStandard(pad)) {
      const trigger = (id: "l2" | "r2") =>
        round(
          clamp(pad.buttons[STANDARD_BUTTONS.indexOf(id)]?.value ?? 0, 0, 1),
          4
        );
      frame.triggers = { l2: trigger("l2"), r2: trigger("r2") };
    }
    countPresses(this.presses, this.held, frame.buttons);
    this.held = frame.buttons;
    for (const button of BUTTONS) {
      frame.presses[button] = this.presses[button];
    }
    frame.t = now;
    // The browser keeps only the newest reading, so this misses the ones that
    // arrived in between, and stays empty while nothing on the controller moves.
    frame.samples = samples;
    return frame;
  }
}

export interface GamepadEnvironment {
  getGamepads: () => readonly (GamepadLike | null)[];
  now: () => number;
  /** Calls back once per screen frame until the returned function is called. */
  everyFrame: (onFrame: () => void) => () => void;
}

const browserEnvironment: GamepadEnvironment = {
  everyFrame: (onFrame) => {
    let request = 0;
    const loop = () => {
      request = requestAnimationFrame(loop);
      onFrame();
    };
    request = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(request);
  },
  getGamepads: () => {
    try {
      return navigator.getGamepads();
    } catch {
      // Missing, or blocked by the page's permissions policy.
      return [];
    }
  },
  now: () => performance.now(),
};

const rumblerOf = (pad: GamepadLike | null): Rumbler | null => {
  const actuator = pad?.vibrationActuator;
  return actuator
    ? {
        start: ({ strong, weak }, durationMs) =>
          actuator.playEffect("dual-rumble", {
            duration: durationMs,
            strongMagnitude: strong,
            weakMagnitude: weak,
          }),
        stop: () => actuator.reset(),
      }
    : null;
};

export const createGamepadSource = (
  environment: GamepadEnvironment = browserEnvironment
): ControllerSource => {
  let reader: GamepadReader | null = null;
  return {
    events: Stream.callback<StreamEvent>((queue) =>
      Effect.acquireRelease(
        Effect.sync(() => {
          const current = new GamepadReader();
          reader = current;
          return environment.everyFrame(() => {
            const pads = environment.getGamepads();
            for (const event of current.poll(pads, environment.now())) {
              Queue.offerUnsafe(queue, event);
            }
          });
        }),
        (stop) => Effect.sync(stop)
      )
    ),
    id: "gamepad",
    rumbler: () =>
      rumblerOf(reader?.current(environment.getGamepads()) ?? null),
  };
};
