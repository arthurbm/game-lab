import type { CameraRig } from "./camera-rig";

/** Drag turns the camera, pinch brings it closer, double click resets it. */
export class OrbitGestures {
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private readonly element: HTMLElement;
  private readonly rig: CameraRig;
  private readonly redraw: () => void;
  private readonly abort = new AbortController();

  constructor(element: HTMLElement, rig: CameraRig, redraw: () => void) {
    this.element = element;
    this.rig = rig;
    this.redraw = redraw;
    element.style.cursor = "grab";
    const { signal } = this.abort;
    element.addEventListener("pointerdown", this.down, { signal });
    element.addEventListener("pointermove", this.move, { signal });
    element.addEventListener("pointerup", this.up, { signal });
    element.addEventListener("pointercancel", this.up, { signal });
    element.addEventListener("dblclick", this.reset, { signal });
  }

  dispose() {
    this.abort.abort();
    this.pointers.clear();
    this.element.style.cursor = "";
    this.rig.endDrag();
    this.reset();
  }

  private readonly down = (event: PointerEvent) => {
    this.element.setPointerCapture(event.pointerId);
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };

  private readonly move = (event: PointerEvent) => {
    const last = this.pointers.get(event.pointerId);
    if (!last) {
      return;
    }
    const others = [...this.pointers].filter(([id]) => id !== event.pointerId);
    const now = { x: event.clientX, y: event.clientY };
    if (others.length === 0) {
      this.rig.drag(now.x - last.x, now.y - last.y);
    } else {
      const [[, other]] = others;
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(now.x - other.x, now.y - other.y);
      if (after > 0) {
        this.rig.zoom(before / after);
      }
    }
    this.pointers.set(event.pointerId, now);
    this.redraw();
  };

  private readonly up = (event: PointerEvent) => {
    this.pointers.delete(event.pointerId);
    if (this.pointers.size === 0) {
      this.rig.endDrag();
    }
  };

  private readonly reset = () => {
    this.rig.reset();
    this.redraw();
  };
}
