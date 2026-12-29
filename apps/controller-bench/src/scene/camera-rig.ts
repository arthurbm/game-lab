import { MathUtils, Vector3 } from "three";
import type { PerspectiveCamera } from "three";

import type { PartId } from "./contract";
import { Spring } from "./spring";

export const FIELD_OF_VIEW = 20;

/** Pose in spherical coordinates: going around the controller never crosses it. */
interface Pose {
  target: Vector3;
  /** Around the vertical axis. 0 is the front; ±π, the triggers. */
  azimuth: number;
  /** From the vertical. 0 is from above. */
  polar: number;
  /** Half width and half height that must fit in the frame. */
  frame: { width: number; height: number };
}

const DEG = MathUtils.DEG2RAD;

const HOME: Pose = {
  target: new Vector3(0, -0.02, 0.14),
  azimuth: 0,
  polar: 33 * DEG,
  frame: { width: 1.18, height: 0.74 },
};

const EXPLODED: Pose = {
  target: new Vector3(0, -0.11, 0.02),
  azimuth: -24 * DEG,
  polar: 62 * DEG,
  frame: { width: 1.45, height: 1.42 },
};

const front = (
  target: [number, number, number],
  azimuth: number,
  polar: number,
  size: number
): Pose => ({
  target: new Vector3(...target),
  azimuth: azimuth * DEG,
  polar: polar * DEG,
  frame: { width: size, height: size * 0.72 },
});

const LEFT_CLUSTER = front([-0.5, 0.1, -0.08], -16, 30, 0.62);
const RIGHT_CLUSTER = front([0.5, 0.1, -0.08], 16, 30, 0.62);
const CENTER = front([0, 0.1, -0.14], 0, 28, 0.62);
const LEFT_STICK = front([-0.33, 0.14, 0.08], -20, 46, 0.56);
const RIGHT_STICK = front([0.33, 0.14, 0.08], 20, 46, 0.56);
const LEFT_SHOULDER = front([-0.52, 0, -0.35], -160, 66, 0.8);
const RIGHT_SHOULDER = front([0.52, 0, -0.35], 160, 66, 0.8);

const GUIDED: Record<PartId, Pose> = {
  dpadUp: LEFT_CLUSTER,
  dpadDown: LEFT_CLUSTER,
  dpadLeft: LEFT_CLUSTER,
  dpadRight: LEFT_CLUSTER,
  share: LEFT_CLUSTER,
  triangle: RIGHT_CLUSTER,
  circle: RIGHT_CLUSTER,
  cross: RIGHT_CLUSTER,
  square: RIGHT_CLUSTER,
  options: RIGHT_CLUSTER,
  touchpad: CENTER,
  "touch-surface": CENTER,
  ps: CENTER,
  l3: LEFT_STICK,
  "stick-left": LEFT_STICK,
  r3: RIGHT_STICK,
  "stick-right": RIGHT_STICK,
  l1: LEFT_SHOULDER,
  l2: LEFT_SHOULDER,
  r1: RIGHT_SHOULDER,
  r2: RIGHT_SHOULDER,
  lightbar: front([0, 0, -0.4], -176, 66, 0.72),
};

const mix = MathUtils.lerp;

/**
 * The camera's only owner. The user's drag adds an offset to the rest pose and
 * guided mode ignores that offset, so the two never fight over the camera.
 */
export class CameraRig {
  private readonly orbit = { azimuth: 0, polar: 0, zoom: 1 };
  private readonly channels = {
    x: new Spring(HOME.target.x),
    y: new Spring(HOME.target.y),
    z: new Spring(HOME.target.z),
    azimuth: new Spring(HOME.azimuth),
    polar: new Spring(HOME.polar),
    distance: new Spring(0),
  };
  private started = false;
  private dragging = false;

  get distance() {
    return this.channels.distance.value;
  }

  drag(dx: number, dy: number) {
    this.dragging = true;
    this.orbit.azimuth -= dx * 0.008;
    this.orbit.polar -= dy * 0.006;
  }

  endDrag() {
    this.dragging = false;
  }

  zoom(factor: number) {
    this.orbit.zoom = MathUtils.clamp(this.orbit.zoom * factor, 0.45, 1.5);
  }

  /** Turns a movement on screen into the controller's own left-right, front-back. */
  toController(dx: number, dy: number) {
    const { value } = this.channels.azimuth;
    const cos = Math.cos(value);
    const sin = Math.sin(value);
    return { x: dx * cos + dy * sin, y: dy * cos - dx * sin };
  }

  /** Back to the rest pose by the shortest way. */
  reset() {
    this.orbit.azimuth = 0;
    this.orbit.polar = 0;
    this.orbit.zoom = 1;
    const turn = Math.PI * 2;
    this.channels.azimuth.value =
      MathUtils.euclideanModulo(this.channels.azimuth.value + Math.PI, turn) -
      Math.PI;
  }

  update(
    camera: PerspectiveCamera,
    options: {
      /** Part to frame. null leaves the camera to the user. */
      framed: PartId | null;
      /** Where the exploded view took the framed part. */
      offset: Vector3;
      explode: number;
      aspect: number;
      instant: boolean;
      dt: number;
    }
  ) {
    const { framed, offset, explode, aspect, instant, dt } = options;
    const base = framed ? GUIDED[framed] : HOME;
    const spread = framed ? 0 : explode;
    if (framed && (this.orbit.azimuth || this.orbit.polar)) {
      this.reset();
    }

    const azimuth = mix(base.azimuth, EXPLODED.azimuth, spread);
    const polar = mix(base.polar, EXPLODED.polar, spread);
    this.orbit.polar =
      MathUtils.clamp(polar + this.orbit.polar, 0.04, Math.PI - 0.04) - polar;

    const width = mix(base.frame.width, EXPLODED.frame.width, spread);
    const height = mix(base.frame.height, EXPLODED.frame.height, spread);
    const slope = Math.tan((FIELD_OF_VIEW / 2) * DEG);
    const distance =
      Math.max(height / slope, width / (slope * aspect)) * this.orbit.zoom;

    const goals = {
      x: mix(base.target.x, EXPLODED.target.x, spread) + offset.x,
      y: mix(base.target.y, EXPLODED.target.y, spread) + offset.y,
      z: mix(base.target.z, EXPLODED.target.z, spread) + offset.z,
      azimuth: azimuth + this.orbit.azimuth,
      polar: polar + this.orbit.polar,
      distance,
    };
    const smoothTime = this.dragging ? 0.09 : 0.42;
    for (const key of Object.keys(goals) as (keyof typeof goals)[]) {
      if (instant || !this.started) {
        this.channels[key].jump(goals[key]);
      } else {
        this.channels[key].step(goals[key], smoothTime, dt);
      }
    }
    this.started = true;

    const c = this.channels;
    const flat = Math.sin(c.polar.value) * c.distance.value;
    camera.position.set(
      c.x.value + Math.sin(c.azimuth.value) * flat,
      c.y.value + Math.cos(c.polar.value) * c.distance.value,
      c.z.value + Math.cos(c.azimuth.value) * flat
    );
    camera.near = Math.max(0.1, c.distance.value - 2.6);
    camera.far = c.distance.value + 2.6;
    camera.lookAt(c.x.value, c.y.value, c.z.value);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}
