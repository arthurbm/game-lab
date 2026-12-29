import { MathUtils, Vector3 } from "three";
import type { PerspectiveCamera } from "three";

import type { PartId } from "./contract";

export const FIELD_OF_VIEW = 20;

/** Pose em coordenadas esféricas: dar a volta no controle nunca o atravessa. */
interface Pose {
  target: Vector3;
  /** Ao redor do eixo vertical. 0 é a frente; ±π, os gatilhos. */
  azimuth: number;
  /** A partir da vertical. 0 é de cima. */
  polar: number;
  /** Meia largura e meia altura que precisam caber no quadro. */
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

/** Mola com amortecimento crítico, estável com qualquer duração de quadro. */
class Spring {
  velocity = 0;
  constructor(public value: number) {}

  step(goal: number, smoothTime: number, dt: number) {
    const omega = 2 / smoothTime;
    const x = omega * dt;
    const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = this.value - goal;
    const temp = (this.velocity + omega * change) * dt;
    this.velocity = (this.velocity - omega * temp) * decay;
    this.value = goal + (change + temp) * decay;
  }

  jump(goal: number) {
    this.value = goal;
    this.velocity = 0;
  }
}

/**
 * Única dona da câmera. O arrasto do usuário soma um desvio à pose de repouso
 * e o modo guiado ignora esse desvio, então os dois nunca disputam a câmera.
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

  /** Volta à pose de repouso pelo caminho mais curto. */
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
      guided: boolean;
      target: PartId | null;
      explode: number;
      aspect: number;
      instant: boolean;
      dt: number;
    }
  ) {
    const { guided, target, explode, aspect, instant, dt } = options;
    const base = guided && target ? GUIDED[target] : HOME;
    const spread = guided && target ? 0 : explode;
    if (guided && (this.orbit.azimuth || this.orbit.polar)) {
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
      x: mix(base.target.x, EXPLODED.target.x, spread),
      y: mix(base.target.y, EXPLODED.target.y, spread),
      z: mix(base.target.z, EXPLODED.target.z, spread),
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
