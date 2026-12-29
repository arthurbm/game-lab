import { useControllerStore } from "@lab/controller/store";
import type { RootState } from "@react-three/fiber";
import { MathUtils, PerspectiveCamera, Quaternion } from "three";
import type { Object3D } from "three";

import type { CameraRig } from "./camera-rig";
import type { Anchors, ControllerSceneProps } from "./contract";
import { ControllerModel } from "./controller-model";
import { InkPipeline } from "./ink-pipeline";
import { motionFusion } from "./motion-fusion";
import type { InkPalette } from "./palette";

/** Target samples per device pixel, from the best to the lightest. */
const QUALITY = [2, 1.5, 1];
const MAX_BUFFER_PIXELS = 7_000_000;

export type LoopProps = Omit<ControllerSceneProps, "className" | "palette"> & {
  palette: InkPalette;
  rig: CameraRig;
  reducedMotion: boolean;
};

/** Eases towards the goal and lands on it, so the drawing can come to rest. */
const settle = (
  value: number,
  goal: number,
  speed: number,
  dt: number,
  slack: number
) => {
  const next = MathUtils.damp(value, goal, speed, dt);
  return Math.abs(next - goal) < slack ? goal : next;
};

/** Everything that happens on a frame, outside React. */
export class SceneLoop {
  readonly model: ControllerModel;
  private readonly ink: InkPipeline;
  private readonly anchors: Anchors = {};
  private readonly turn = new Quaternion();
  private explode: number;
  private power = 0;
  private clock = 0;
  /** What the last drawing showed, and the buffer for the next comparison. */
  private drawn: number[] = [];
  private next: number[] = [];
  private quality = 0;
  private slow = 0;
  private counted = 0;

  constructor(source: Object3D, explode: number) {
    this.model = new ControllerModel(source);
    this.ink = new InkPipeline(this.model.shared);
    this.explode = explode;
  }

  frame(state: RootState, rawDelta: number, props: LoopProps) {
    const { scene, camera, size } = state;
    if (!(camera instanceof PerspectiveCamera)) {
      return;
    }
    // After the tab sleeps, the first interval is huge.
    const dt = Math.min(rawDelta, 0.05);
    this.clock += dt;
    this.updateModel(props, dt);
    props.rig.update(camera, {
      aspect: size.width / Math.max(1, size.height),
      dt,
      explode: this.explode,
      guided: props.view === "guided",
      instant: props.reducedMotion,
      target: props.target ?? null,
    });
    scene.updateMatrixWorld();

    if (props.onAnchors) {
      this.model.projectAnchors(this.anchors, camera, size.width, size.height);
      props.onAnchors(this.anchors);
    }

    if (this.unchanged(state, camera, props.palette)) {
      this.counted = 0;
      return;
    }
    this.watchPace(rawDelta);
    this.draw(state, camera);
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
      explode: this.explode,
      palette,
      power: this.power,
      pulse: reducedMotion ? 0.8 : 0.5 - 0.5 * Math.cos(this.clock * 5.2),
      target: props.target ?? null,
      verdicts: props.verdicts ?? {},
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
    if (rawDelta > 0.024 && rawDelta < 0.2) {
      this.slow += 1;
    }
    if (this.counted >= 90) {
      if (this.slow > 45 && this.quality < QUALITY.length - 1) {
        this.quality += 1;
      }
      this.counted = 0;
      this.slow = 0;
    }
  }

  private draw({ gl, scene, size }: RootState, camera: PerspectiveCamera) {
    const ratio = gl.getPixelRatio();
    const pixels = size.width * size.height * ratio * ratio;
    const samples = Math.min(
      QUALITY[this.quality] / Math.min(ratio, 1.6),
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
