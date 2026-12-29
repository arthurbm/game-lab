import { useControllerStore } from "@lab/controller/store";
import type { RootState } from "@react-three/fiber";
import {
  MathUtils,
  PerspectiveCamera,
  Quaternion,
  Raycaster,
  Vector2,
  Vector3,
} from "three";
import type { Object3D } from "three";

import { FIELD_OF_VIEW } from "./camera-rig";
import type { CameraRig } from "./camera-rig";
import type { Anchors, ControllerSceneProps, PartId } from "./contract";
import { ControllerModel } from "./controller-model";
import type { Picked } from "./controller-model";
import { InkPipeline } from "./ink-pipeline";
import type { SceneModel } from "./models/types";
import { motionFusion } from "./motion-fusion";
import type { InkPalette } from "./palette";
import { settle } from "./spring";

/** Target samples per device pixel, from the best to the lightest. */
const QUALITY = [2, 1.5, 1, 0.75];
const MAX_BUFFER_PIXELS = 7_000_000;
/** Identical frames in a row before the loop goes to sleep. */
const STILL_FRAMES = 12;

export type LoopProps = Omit<
  ControllerSceneProps,
  "className" | "model" | "palette"
> & {
  hovered: PartId | null;
  palette: InkPalette;
  rig: CameraRig;
  reducedMotion: boolean;
};

const NOBODY: PartId[] = [];

/** CSS pixels that one unit of the model takes, around the framed point. */
export const pixelsPerUnit = ({ size }: RootState, rig: CameraRig) =>
  size.height /
  (2 * rig.distance * Math.tan((FIELD_OF_VIEW * MathUtils.DEG2RAD) / 2));

/** Everything that happens on a frame, outside React. */
export class SceneLoop {
  readonly model: ControllerModel;
  private readonly ink: InkPipeline;
  private readonly anchors: Anchors = {};
  private readonly turn = new Quaternion();
  private readonly offset = new Vector3();
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private explode: number;
  private power = 0;
  private clock = 0;
  /** What the last drawing showed, and the buffer for the next comparison. */
  private drawn: number[] = [];
  private next: number[] = [];
  private quality = 0;
  private slow = 0;
  private counted = 0;
  private still = 0;

  constructor(source: Object3D, spec: SceneModel, explode: number) {
    this.model = new ControllerModel(source, spec);
    this.ink = new InkPipeline(this.model.shared);
    this.explode = explode;
  }

  /** Returns true while there is movement left to draw. */
  frame(state: RootState, rawDelta: number, props: LoopProps) {
    const { scene, camera, size } = state;
    if (!(camera instanceof PerspectiveCamera)) {
      return false;
    }
    // After a pause, the first interval counts the whole time asleep.
    const asleep = this.still >= STILL_FRAMES;
    const dt = asleep ? 1 / 60 : Math.min(rawDelta, 0.05);
    this.clock += dt;
    this.updateModel(props, dt);
    this.aim(camera, size.width / Math.max(1, size.height), props, dt);
    scene.updateMatrixWorld();

    if (props.onAnchors) {
      this.model.projectAnchors(this.anchors, camera, size.width, size.height);
      props.onAnchors(this.anchors);
    }

    if (this.unchanged(state, camera, props.palette)) {
      this.counted = 0;
      this.still += 1;
      if (this.still === STILL_FRAMES && this.quality > 0) {
        // Movement hides a coarse drawing; at rest there is time for a fine one.
        this.draw(state, camera, QUALITY[0]);
      }
      return this.still < STILL_FRAMES;
    }
    if (!asleep) {
      this.watchPace(rawDelta);
    }
    this.still = 0;
    this.draw(state, camera, QUALITY[this.quality]);
    return true;
  }

  /** Draws again even if nothing changed: the canvas lost what it had. */
  forget() {
    this.drawn.length = 0;
    this.still = 0;
  }

  /**
   * The part at a point of the canvas, in CSS pixels. `slop` widens the aim for
   * fingers and small drawings: the exact point always wins.
   */
  pick({ camera, size }: RootState, x: number, y: number, slop: number) {
    const at = (px: number, py: number): Picked | null => {
      this.pointer.set((px / size.width) * 2 - 1, 1 - (py / size.height) * 2);
      this.raycaster.setFromCamera(this.pointer, camera);
      return this.model.pick(this.raycaster);
    };
    const exact = at(x, y);
    if (exact) {
      return exact;
    }
    for (const reach of slop > 0 ? [slop / 2, slop] : []) {
      for (let i = 0; i < 8; i += 1) {
        const angle = (i * Math.PI) / 4;
        const near = at(
          x + Math.cos(angle) * reach,
          y + Math.sin(angle) * reach
        );
        if (near) {
          return near;
        }
      }
    }
    return null;
  }

  private updateModel(props: LoopProps, dt: number) {
    const { model } = this;
    const { palette, reducedMotion, view } = props;
    const { connection, frame } = useControllerStore.getState();

    model.input.update(view === "static" ? null : frame, dt);
    // The light stays off in the report: its colour would pass for a verdict.
    const connected = view !== "static" && connection.status === "connected";
    this.power = settle(this.power, connected ? 1 : 0, 6, dt, 0.002);

    const explode = MathUtils.clamp(props.explode ?? 0, 0, 1);
    this.explode = reducedMotion
      ? explode
      : settle(this.explode, explode, 7, dt, 0.0005);

    motionFusion.update(frame);
    if (view === "live" && props.followMotion) {
      motionFusion.read(this.turn);
    } else {
      this.turn.identity();
    }
    const { quaternion } = model.group;
    quaternion.slerp(this.turn, 1 - Math.exp(-dt * 22));
    if (quaternion.angleTo(this.turn) < 0.0005) {
      quaternion.copy(this.turn);
    }

    model.update({
      dt,
      explode: this.explode,
      hovered: props.hovered,
      instant: reducedMotion,
      palette,
      power: this.power,
      pulse: reducedMotion ? 0.8 : 0.5 - 0.5 * Math.cos(this.clock * 5.2),
      suspects: props.suspects ?? NOBODY,
      target: props.target ?? null,
      verdicts: props.verdicts ?? {},
    });
  }

  private aim(
    camera: PerspectiveCamera,
    aspect: number,
    props: LoopProps,
    dt: number
  ) {
    const requested = props.view === "guided" ? props.target : null;
    const framed = props.focus ?? requested ?? null;
    if (framed) {
      this.model.offsetOf(framed, this.explode, this.offset);
    } else {
      this.offset.set(0, 0, 0);
    }
    props.rig.update(camera, {
      aspect,
      dt,
      explode: this.explode,
      framed,
      instant: props.reducedMotion,
      offset: this.offset,
      poses: this.model.spec.camera,
    });
  }

  /** Nothing changed since the last drawing: the screen is already right. */
  private unchanged(
    { gl, size }: RootState,
    camera: PerspectiveCamera,
    palette: InkPalette
  ) {
    const { next, drawn } = this;
    next.length = 0;
    this.model.signature(next);
    next.push(
      ...camera.matrixWorld.elements,
      camera.projectionMatrix.elements[0],
      size.width,
      size.height,
      gl.getPixelRatio(),
      this.quality
    );
    for (const color of [palette.paper, palette.ink, palette.body]) {
      next.push(color.r, color.g, color.b);
    }
    if (
      next.length === drawn.length &&
      next.every((v, i) => Math.abs(v - drawn[i]) < 1e-4)
    ) {
      return true;
    }
    this.drawn = next;
    this.next = drawn;
    return false;
  }

  /** Lowers the density if the graphics card cannot keep the screen's pace. */
  private watchPace(rawDelta: number) {
    this.counted += 1;
    // The slower the frame, the sooner to give up on the current density.
    if (rawDelta > 0.05 && rawDelta < 2) {
      this.slow += Math.min(20, rawDelta * 60);
    } else if (rawDelta > 0.024) {
      this.slow += 1;
    }
    const verySlow = this.slow > 60;
    if (this.counted >= 90 || verySlow) {
      if (this.slow > 45 && this.quality < QUALITY.length - 1) {
        this.quality += 1;
      }
      this.counted = 0;
      this.slow = 0;
    }
  }

  private draw(
    { gl, scene, size }: RootState,
    camera: PerspectiveCamera,
    density: number
  ) {
    const ratio = gl.getPixelRatio();
    const pixels = size.width * size.height * ratio * ratio;
    const samples = Math.min(
      density / Math.min(ratio, 1.6),
      Math.sqrt(MAX_BUFFER_PIXELS / pixels)
    );
    this.ink.resize(gl, samples);
    const { uniforms } = this.model.assembly;
    uniforms.uViewport.value.copy(this.ink.bufferSize);
    uniforms.uWidth.value = samples * ratio * 1.1;
    this.ink.render(gl, scene, camera);
  }

  dispose() {
    this.model.dispose();
    this.ink.dispose();
  }
}
