import type { ButtonId, StickId, TriggerId } from "@lab/controller/contract";

import type { PartId, SceneGestures } from "./contract";
import type { Picked } from "./controller-model";

/** Movement, in CSS pixels, that turns a tap on a stick into a drag. */
const TAP_SLACK = 5;
/** A stick tap has no "down" of its own: it is only known on release. */
const CLICK_MS = 140;
/** Drag that relaxes a trigger from fully pressed to released. */
const TRIGGER_DRAG = 90;
const FINGER_SLOP = 12;

/** What the gestures need from the scene, wherever it lives. */
export interface GestureScene {
  callbacks: () => SceneGestures;
  /** Point in client pixels. */
  pick: (x: number, y: number, slop: number) => Picked | null;
  /** Drag length, in CSS pixels, that tilts a stick all the way. */
  stickReach: () => number;
  toController: (dx: number, dy: number) => { x: number; y: number };
  onHover: (part: PartId | null) => void;
}

interface Hold {
  picked: Picked;
  x: number;
  y: number;
  moved: boolean;
}

const stickOf = (part: PartId): StickId | null => {
  if (part === "stick-left") {
    return "left";
  }
  return part === "stick-right" ? "right" : null;
};

const isTrigger = (button: ButtonId | null): button is TriggerId =>
  button === "l2" || button === "r2";

/**
 * Turns pointers on the drawing into presses and stick movement. On touch only
 * a gesture that starts on a stick is kept from the page; any other scrolls it,
 * and the browser then cancels the pointer, which releases the button.
 */
export class PartGestures {
  private readonly holds = new Map<number, Hold>();
  private readonly element: HTMLElement;
  private readonly scene: GestureScene;
  private readonly abort = new AbortController();
  private readonly clicks = new Map<ButtonId, ReturnType<typeof setTimeout>>();
  private hovered: PartId | null = null;

  constructor(element: HTMLElement, scene: GestureScene) {
    this.element = element;
    this.scene = scene;
    const { signal } = this.abort;
    element.addEventListener("pointerdown", this.down, { signal });
    element.addEventListener("pointermove", this.move, { signal });
    element.addEventListener("pointerup", this.up, { signal });
    element.addEventListener("pointercancel", this.cancel, { signal });
    element.addEventListener("lostpointercapture", this.lost, { signal });
    element.addEventListener("pointerleave", this.leave, { signal });
    element.addEventListener("contextmenu", this.menu, { signal });
    // React registers touch listeners as passive, and those cannot hold the
    // page still. touch-action cannot either: it is read before we know the part.
    element.addEventListener("touchstart", this.hold, {
      passive: false,
      signal,
    });
  }

  dispose() {
    this.abort.abort();
    for (const id of this.holds.keys()) {
      this.release(id, false);
    }
    for (const [button, timer] of this.clicks) {
      clearTimeout(timer);
      this.scene.callbacks().onPartPress?.(button, false);
    }
    this.clicks.clear();
    this.hover(null);
    this.element.style.cursor = "";
  }

  private readonly hold = (event: TouchEvent) => {
    for (const touch of event.changedTouches) {
      const picked = this.scene.pick(touch.clientX, touch.clientY, FINGER_SLOP);
      if (picked && stickOf(picked.part) && event.cancelable) {
        event.preventDefault();
      }
    }
  };

  private readonly down = (event: PointerEvent) => {
    if (event.button !== 0 || this.holds.has(event.pointerId)) {
      return;
    }
    const slop = event.pointerType === "mouse" ? 0 : FINGER_SLOP;
    const picked = this.scene.pick(event.clientX, event.clientY, slop);
    if (!picked) {
      return;
    }
    const stick = stickOf(picked.part);
    if (!stick && !picked.button) {
      return;
    }
    this.holds.set(event.pointerId, {
      moved: false,
      picked,
      x: event.clientX,
      y: event.clientY,
    });
    // A mouse drag must not start a text selection around the drawing.
    if (event.pointerType === "mouse") {
      event.preventDefault();
    }
    if (stick || event.pointerType === "mouse") {
      this.element.setPointerCapture(event.pointerId);
    }
    if (!stick && picked.button) {
      this.press(picked.button, true);
      if (isTrigger(picked.button)) {
        this.scene.callbacks().onTriggerMove?.(picked.button, 1);
      }
    }
    this.showCursor(picked, true);
  };

  private readonly move = (event: PointerEvent) => {
    const held = this.holds.get(event.pointerId);
    if (!held) {
      if (event.pointerType === "mouse") {
        const picked = this.scene.pick(event.clientX, event.clientY, 0);
        this.hover(picked);
      }
      return;
    }
    const dx = event.clientX - held.x;
    const dy = event.clientY - held.y;
    if (!held.moved && Math.hypot(dx, dy) < TAP_SLACK) {
      return;
    }
    held.moved = true;
    const { button, part } = held.picked;
    const stick = stickOf(part);
    if (stick) {
      const reach = this.scene.stickReach();
      const { x, y } = this.scene.toController(dx / reach, dy / reach);
      const length = Math.max(1, Math.hypot(x, y));
      this.scene
        .callbacks()
        .onStickMove?.(stick, { x: x / length, y: y / length });
    } else if (isTrigger(button) && event.pointerType === "mouse") {
      const value = Math.min(1, Math.max(0, 1 - Math.abs(dy) / TRIGGER_DRAG));
      this.scene.callbacks().onTriggerMove?.(button, value);
    }
  };

  private readonly up = (event: PointerEvent) => {
    this.release(event.pointerId, true);
    if (event.pointerType === "mouse") {
      this.hover(this.scene.pick(event.clientX, event.clientY, 0));
    }
  };

  private readonly cancel = (event: PointerEvent) => {
    this.release(event.pointerId, false);
  };

  private readonly lost = (event: PointerEvent) => {
    // Capturing a finger takes it from the canvas, which announces its loss too.
    if (event.target === this.element) {
      this.release(event.pointerId, false);
    }
  };

  private readonly leave = (event: PointerEvent) => {
    // A finger that leaves without capture has no pointerup here.
    if (!this.element.hasPointerCapture(event.pointerId)) {
      this.release(event.pointerId, false);
    }
    this.hover(null);
  };

  private readonly menu = (event: Event) => {
    if (this.holds.size > 0) {
      event.preventDefault();
    }
  };

  private release(id: number, finished: boolean) {
    const held = this.holds.get(id);
    if (!held) {
      return;
    }
    this.holds.delete(id);
    const { button, part } = held.picked;
    const stick = stickOf(part);
    if (stick) {
      if (held.moved) {
        this.scene.callbacks().onStickMove?.(stick, null);
      } else if (finished && button) {
        this.click(button);
      }
      return;
    }
    if (button) {
      this.press(button, false);
      if (isTrigger(button)) {
        this.scene.callbacks().onTriggerMove?.(button, 0);
      }
    }
  }

  private press(button: ButtonId, down: boolean) {
    this.scene.callbacks().onPartPress?.(button, down);
  }

  private click(button: ButtonId) {
    const running = this.clicks.get(button);
    if (running) {
      clearTimeout(running);
      this.press(button, false);
    }
    this.press(button, true);
    this.clicks.set(
      button,
      setTimeout(() => {
        this.clicks.delete(button);
        this.press(button, false);
      }, CLICK_MS)
    );
  }

  private hover(picked: Picked | null) {
    const usable = picked && (picked.button || stickOf(picked.part));
    this.showCursor(usable ? picked : null, false);
    const next = usable ? picked.part : null;
    if (next !== this.hovered) {
      this.hovered = next;
      this.scene.onHover(next);
    }
  }

  private showCursor(picked: Picked | null, held: boolean) {
    let cursor = "";
    if (picked && stickOf(picked.part)) {
      cursor = held ? "grabbing" : "grab";
    } else if (picked) {
      cursor = "pointer";
    }
    this.element.style.cursor = cursor;
  }
}
