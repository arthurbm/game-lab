import { MathUtils } from "three";
import type { PerspectiveCamera, Vector3 } from "three";

import type { PartId } from "./contract";
import type { PoseSpec, SceneModel } from "./models/types";
import { Spring } from "./spring";

export const FIELD_OF_VIEW = 20;

const DEG = MathUtils.DEG2RAD;

const mix = MathUtils.lerp;

/**
 * The camera's only owner. The user's drag adds an offset to the rest pose and
 * guided mode ignores that offset, so the two never fight over the camera.
 */
export class CameraRig {
  private readonly orbit = { azimuth: 0, polar: 0, zoom: 1 };
  private readonly channels = {
    azimuth: new Spring(0),
    x: new Spring(0),
    y: new Spring(0),
    z: new Spring(0),
    polar: new Spring(0),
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
      poses: SceneModel["camera"];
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
    const { poses, framed, offset, explode, aspect, instant, dt } = options;
    const { exploded, home } = poses;
    const base: PoseSpec = (framed && poses.parts[framed]) || home;
    const spread = framed ? 0 : explode;
    if (framed && (this.orbit.azimuth || this.orbit.polar)) {
      this.reset();
    }

    const azimuth = mix(base.azimuth, exploded.azimuth, spread) * DEG;
    const polar = mix(base.polar, exploded.polar, spread) * DEG;
    this.orbit.polar =
      MathUtils.clamp(polar + this.orbit.polar, 0.04, Math.PI - 0.04) - polar;

    const width = mix(base.frame.width, exploded.frame.width, spread);
    const height = mix(base.frame.height, exploded.frame.height, spread);
    const slope = Math.tan((FIELD_OF_VIEW / 2) * DEG);
    const distance =
      Math.max(height / slope, width / (slope * aspect)) * this.orbit.zoom;

    const goals = {
      x: mix(base.target[0], exploded.target[0], spread) + offset.x,
      y: mix(base.target[1], exploded.target[1], spread) + offset.y,
      z: mix(base.target[2], exploded.target[2], spread) + offset.z,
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
