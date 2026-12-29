import { Quaternion, Vector3 } from "three";
import type { Object3D, PerspectiveCamera } from "three";

import type { Anchors, PartId } from "./contract";

/** Side of the octahedral map baked by scripts/build-model.ts. */
const OCTA = 24;

export interface BakedAnchor {
  position: [number, number, number];
  normal: [number, number, number];
  /** One bit per direction: 1 when nothing covers the part seen from there. */
  visibility: string;
}

export class AnchorProbe {
  readonly part: PartId;
  private readonly node: Object3D;
  private readonly model: Object3D;
  private readonly position: Vector3;
  private readonly normal: Vector3;
  private readonly bits: Uint8Array;
  private readonly world = new Vector3();
  private readonly direction = new Vector3();
  private readonly facing = new Vector3();
  private readonly turn = new Quaternion();
  private wasVisible = false;

  constructor(
    part: PartId,
    node: Object3D,
    model: Object3D,
    baked: BakedAnchor
  ) {
    this.part = part;
    this.node = node;
    this.model = model;
    this.position = new Vector3(...baked.position);
    this.normal = new Vector3(...baked.normal);
    this.bits = Uint8Array.from(
      atob(baked.visibility),
      (c) => c.codePointAt(0) ?? 0
    );
  }

  project(
    into: Anchors,
    camera: PerspectiveCamera,
    width: number,
    height: number
  ) {
    const world = this.world
      .copy(this.position)
      .applyMatrix4(this.node.matrixWorld);
    this.direction.copy(camera.position).sub(world).normalize();
    this.node.getWorldQuaternion(this.turn);
    const facing = this.facing
      .copy(this.normal)
      .applyQuaternion(this.turn)
      .dot(this.direction);
    this.model.getWorldQuaternion(this.turn).invert();
    const open = this.openness(this.direction.applyQuaternion(this.turn));
    world.project(camera);
    const x = (world.x * 0.5 + 0.5) * width;
    const y = (0.5 - world.y * 0.5) * height;
    // Different thresholds to enter and leave, or the line flickers at the limit.
    const slack = this.wasVisible ? 0.12 : 0;
    const visible =
      facing > 0.12 - slack / 2 &&
      open > 0.5 - slack &&
      x >= 0 &&
      y >= 0 &&
      x <= width &&
      y <= height;
    this.wasVisible = visible;
    const slot = into[this.part];
    if (!slot) {
      into[this.part] = { visible, x, y };
      return;
    }
    slot.x = x;
    slot.y = y;
    slot.visible = visible;
  }

  /** Average of the map's four neighbouring texels, from 0 to 1. */
  private openness(d: Vector3) {
    const sum = Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z);
    let u = d.x / sum;
    let v = d.z / sum;
    if (d.y < 0) {
      const pu = u;
      u = (1 - Math.abs(v)) * (pu < 0 ? -1 : 1);
      v = (1 - Math.abs(pu)) * (v < 0 ? -1 : 1);
    }
    const fx = (u * 0.5 + 0.5) * OCTA - 0.5;
    const fy = (v * 0.5 + 0.5) * OCTA - 0.5;
    const x = Math.floor(fx);
    const y = Math.floor(fy);
    const sx = fx - x;
    const sy = fy - y;
    return (
      (this.bit(x, y) * (1 - sx) + this.bit(x + 1, y) * sx) * (1 - sy) +
      (this.bit(x, y + 1) * (1 - sx) + this.bit(x + 1, y + 1) * sx) * sy
    );
  }

  private bit(x: number, y: number) {
    const cx = Math.min(OCTA - 1, Math.max(0, x));
    const cy = Math.min(OCTA - 1, Math.max(0, y));
    const i = cy * OCTA + cx;
    // oxlint-disable-next-line no-bitwise -- this is a bit mask
    return (this.bits[i >> 3] >> (i & 7)) & 1;
  }
}
