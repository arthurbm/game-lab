import { BUTTONS } from "@lab/controller/contract";
import type {
  ButtonId,
  ControllerFrame,
  StickId,
  TriggerId,
  Vec2,
} from "@lab/controller/contract";
import { MathUtils } from "three";

export const TRAIL_LENGTH = 14;
export const FINGERS = 2;
const TRAIL_SECONDS = 0.45;
/** A tap shorter than one frame still shows for this long. */
const HOLD_SECONDS = 0.07;
const AFTERGLOW_SECONDS = 0.16;

interface ButtonState {
  count: number;
  hold: number;
  /** 0 to 1: how far down the button is. */
  depth: number;
  /** 0 to 1: how lit it is, lingering after release. */
  glow: number;
}

interface Finger {
  id: number | null;
  strength: number;
  trail: { x: number; y: number; age: number }[];
}

/** The controller's smoothed values, ready to become pose and ink. */
export class LiveInput {
  readonly buttons = Object.fromEntries(
    BUTTONS.map((b) => [b, { count: -1, hold: 0, depth: 0, glow: 0 }])
  ) as Record<ButtonId, ButtonState>;
  readonly sticks: Record<StickId, Vec2> = {
    left: { x: 0, y: 0 },
    right: { x: 0, y: 0 },
  };
  readonly triggers: Record<TriggerId, number> = { l2: 0, r2: 0 };
  readonly fingers: Finger[] = Array.from({ length: FINGERS }, () => ({
    id: null,
    strength: 0,
    trail: [],
  }));

  /** A null `frame` takes everything back to rest. */
  update(frame: ControllerFrame | null, dt: number) {
    for (const id of BUTTONS) {
      this.updateButton(id, frame, dt);
    }

    const follow = 1 - Math.exp(-dt * 45);
    for (const side of ["left", "right"] as const) {
      const now = this.sticks[side];
      const goal = frame?.sticks[side];
      now.x += ((goal?.x ?? 0) - now.x) * follow;
      now.y += ((goal?.y ?? 0) - now.y) * follow;
    }
    for (const id of ["l2", "r2"] as const) {
      this.triggers[id] +=
        ((frame?.triggers[id] ?? 0) - this.triggers[id]) * follow;
    }

    this.updateFingers(frame, dt);
  }

  private updateButton(
    id: ButtonId,
    frame: ControllerFrame | null,
    dt: number
  ) {
    const state = this.buttons[id];
    const down = frame?.buttons[id] ?? false;
    const count = frame?.presses[id] ?? state.count;
    // The counter only means a tap when it rises; reconnecting resets it.
    if (state.count >= 0 && count > state.count) {
      state.hold = HOLD_SECONDS;
    }
    state.count = count;
    state.hold = Math.max(0, state.hold - dt);
    const pressed = down || state.hold > 0;
    state.depth = MathUtils.damp(state.depth, pressed ? 1 : 0, 38, dt);
    if (pressed) {
      state.glow = 1;
    } else {
      const fading = state.glow * Math.exp(-dt / AFTERGLOW_SECONDS);
      state.glow = state.glow < 0.004 ? 0 : fading;
    }
  }

  private updateFingers(frame: ControllerFrame | null, dt: number) {
    const touches = frame?.touches ?? [];
    for (const finger of this.fingers) {
      if (!touches.some((touch) => touch.id === finger.id)) {
        finger.id = null;
      }
    }
    for (const { id, ...raw } of touches) {
      const touch = {
        id,
        x: MathUtils.clamp(raw.x, 0, 1),
        y: MathUtils.clamp(raw.y, 0, 1),
      };
      let finger = this.fingers.find((f) => f.id === touch.id);
      if (!finger) {
        finger = this.fingers.find((f) => f.id === null);
        if (!finger) {
          continue;
        }
        finger.id = touch.id;
        finger.trail = [];
      }
      const head = finger.trail.at(0);
      if (!head || Math.hypot(head.x - touch.x, head.y - touch.y) > 0.012) {
        finger.trail.unshift({ x: touch.x, y: touch.y, age: 0 });
      } else {
        Object.assign(head, { x: touch.x, y: touch.y, age: 0 });
      }
    }
    for (const finger of this.fingers) {
      finger.strength = MathUtils.damp(
        finger.strength,
        finger.id === null ? 0 : 1,
        finger.id === null ? 9 : 40,
        dt
      );
      for (const point of finger.trail) {
        point.age += dt / TRAIL_SECONDS;
      }
      finger.trail = finger.trail
        .filter((p, i) => p.age < 1 || i === 0)
        .slice(0, TRAIL_LENGTH);
    }
  }
}
