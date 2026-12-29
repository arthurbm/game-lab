import type { ButtonId, StickId, TriggerId } from "@lab/controller/contract";
import {
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  NoColorSpace,
  Quaternion,
  Vector2,
  Vector3,
} from "three";
import type {
  Object3D,
  PerspectiveCamera,
  Raycaster,
  ShaderMaterial,
  Texture,
} from "three";

import type { Verdict } from "@/diagnosis/contract";

import { AnchorProbe } from "./anchors";
import type { BakedAnchor } from "./anchors";
import type { Anchors, PartId } from "./contract";
import { LiveInput, TRAIL_LENGTH } from "./live-input";
import { KIND } from "./models/types";
import type { NodeSpec, SceneModel } from "./models/types";
import type { InkPalette } from "./palette";
import { PART_IDS } from "./parts";
import { settle } from "./spring";
import {
  Tint,
  createAssemblyMaterial,
  createSharedUniforms,
  createSurfaceMaterial,
} from "./surface-material";

interface Piece {
  spec: NodeSpec;
  node: Object3D;
  home: Vector3;
  tint: Tint;
  innerTint: Tint;
  materials: ShaderMaterial[];
  /** 0 to 1: how suspicious the part looks, and how faded. */
  mark: number;
  fade: number;
}

/** What lies under a point of the screen. */
export interface Picked {
  part: PartId;
  button: ButtonId | null;
}

interface Paint {
  tint: Tint;
  glow: number;
}

export interface ModelState {
  palette: InkPalette;
  target: PartId | null;
  /** 0 to 1: how strong the requested part's pulse is right now. */
  pulse: number;
  verdicts: Partial<Record<PartId, Verdict>>;
  suspects: PartId[];
  /** Part under the mouse. */
  hovered: PartId | null;
  dt: number;
  /** Jump instead of easing. */
  instant: boolean;
  explode: number;
  /** 0 to 1: the controller's light is on. */
  power: number;
}

/** The GLB holds quantized integers; the shader wants sizes from the part's pivot. */
const bakeTransform = (mesh: Mesh) => {
  mesh.updateMatrix();
  const geometry = mesh.geometry.clone();
  const { position, normal } = geometry.attributes;
  const positions = new Float32Array(position.count * 3);
  const normals = new Float32Array(position.count * 3);
  const v = new Vector3();
  for (let i = 0; i < position.count; i += 1) {
    v.fromBufferAttribute(position, i)
      .applyMatrix4(mesh.matrix)
      .toArray(positions, i * 3);
    v.fromBufferAttribute(normal, i)
      .normalize()
      .toArray(normals, i * 3);
  }
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
};

/** Moves a part towards suspicion or towards the faded background. */
const accuse = (
  piece: Piece,
  { suspects, dt, instant }: Pick<ModelState, "suspects" | "dt" | "instant">
) => {
  const { part, inner } = piece.spec;
  const accused = suspects.some((id) => id === part || id === inner);
  const mark = accused ? 1 : 0;
  const fade = suspects.length > 0 && !accused ? 1 : 0;
  piece.mark = instant ? mark : settle(piece.mark, mark, 9, dt, 0.004);
  piece.fade = instant ? fade : settle(piece.fade, fade, 9, dt, 0.004);
};

export class ControllerModel {
  readonly spec: SceneModel;
  readonly group = new Group();
  readonly shared = createSharedUniforms();
  readonly input = new LiveInput();
  readonly assembly: ShaderMaterial;
  private readonly pieces: Piece[] = [];
  private readonly probes: AnchorProbe[] = [];
  private readonly frontLight: AnchorProbe | null;
  private readonly lines: Mesh;
  private readonly paints = Object.fromEntries(
    PART_IDS.map((id) => [id, { tint: new Tint(), glow: 0 }])
  ) as Record<PartId, Paint>;
  private readonly axis = new Vector3();
  private readonly turn = new Quaternion();

  constructor(source: Object3D, spec: SceneModel) {
    this.spec = spec;
    const ends: { at: Vector3; offset: Vector3 }[] = [];
    for (const [index, [name, part]] of Object.entries(spec.nodes).entries()) {
      const original = source.getObjectByName(name);
      if (!original) {
        throw new Error(`The model has no part "${name}"`);
      }
      const node = new Group();
      node.name = name;
      const home = original.position.clone();
      node.position.copy(home);
      const tint = new Tint();
      const innerTint = new Tint();
      const materials: ShaderMaterial[] = [];
      for (const child of original.children) {
        if (!(child instanceof Mesh)) {
          continue;
        }
        const geometry = bakeTransform(child);
        const box = geometry.boundingBox;
        let print: Texture | null = null;
        if (child.name.endsWith("-print")) {
          const { material } = child;
          if (material instanceof MeshStandardMaterial) {
            print = material.map;
          }
          if (print) {
            print.colorSpace = NoColorSpace;
            print.anisotropy = 8;
          }
        }
        const material = createSurfaceMaterial(this.shared, spec, {
          id: index + 1,
          kind: part.kind,
          pivot: home,
          tint,
          innerTint,
          print,
          fill: new Vector2(box?.min.y ?? 0, box?.max.y ?? 1),
        });
        materials.push(material);
        node.add(new Mesh(geometry, material));
      }
      this.group.add(node);
      this.pieces.push({
        fade: 0,
        home,
        innerTint,
        mark: 0,
        materials,
        node,
        spec: part,
        tint,
      });

      const anchors = original.userData.anchors as
        | Partial<Record<PartId, BakedAnchor>>
        | undefined;
      for (const [id, baked] of Object.entries(anchors ?? {})) {
        this.probes.push(
          new AnchorProbe(id as PartId, node, this.group, baked)
        );
      }

      const offset = new Vector3(...part.explode);
      if (offset.lengthSq() > 0) {
        for (const at of part.lines ?? [home.toArray()]) {
          ends.push({ at: new Vector3(...at), offset });
        }
      }
    }

    this.frontLight = this.findFrontLight(source);
    this.assembly = createAssemblyMaterial(this.shared);
    this.lines = new Mesh(assemblyGeometry(ends), this.assembly);
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
  }

  private findFrontLight(source: Object3D) {
    const { frontLight, nodes } = this.spec;
    if (!frontLight) {
      return null;
    }
    const { at, node: name, visibleLike } = frontLight;
    const light = this.pieces.find(({ node }) => node.name === name);
    const [host] =
      Object.entries(nodes).find(
        ([, { part, inner }]) => part === visibleLike || inner === visibleLike
      ) ?? [];
    const baked = source.getObjectByName(host ?? "")?.userData.anchors[
      visibleLike
    ] as BakedAnchor | undefined;
    if (!light || !baked) {
      throw new Error("The model has no front light");
    }
    return new AnchorProbe("lightbar", light.node, this.group, {
      ...baked,
      position: at,
    });
  }

  /** Applies input, verdicts and target to the parts. */
  update(state: ModelState) {
    const { palette, explode } = state;
    for (const [key, color] of [
      ["uPaper", palette.paper],
      ["uInk", palette.ink],
      ["uBody", palette.body],
      ["uShade", palette.bodyShade],
      ["uPart", palette.part],
      ["uActive", palette.active],
      ["uFault", palette.verdicts["no-response"]],
    ] as const) {
      this.shared[key].value.copy(color);
    }
    this.assembly.uniforms.uExplode.value = explode;
    this.lines.visible = explode > 0.01;
    this.mixPaints(state);
    let suspicion = 0;
    let faded = 0;

    for (const piece of this.pieces) {
      const { spec, node, home } = piece;
      node.position.set(
        home.x + spec.explode[0] * explode,
        home.y + spec.explode[1] * explode,
        home.z + spec.explode[2] * explode
      );
      this.pose(piece);
      accuse(piece, state);
      this.paint(piece);
      suspicion = Math.max(suspicion, piece.mark);
      faded = Math.max(faded, piece.fade);
    }
    this.shared.uSuspicion.value = suspicion;
    this.assembly.uniforms.uFade.value = faded;
  }

  private pose({ spec, node }: Piece) {
    const { input } = this;
    const button = spec.kind === KIND.stick ? spec.inner : spec.part;
    if (spec.press && button && button in input.buttons) {
      const { depth } = input.buttons[button as ButtonId];
      this.axis.set(...spec.press).multiplyScalar(depth);
      node.position.add(this.axis);
    }
    if (spec.kind === KIND.trigger) {
      node.rotation.x =
        -input.triggers[spec.part as TriggerId] * this.spec.travel.trigger;
    }
    if (spec.kind === KIND.stick) {
      const lean = this.stickOf(spec);
      const amount = Math.min(1.1, Math.hypot(lean.x, lean.y));
      if (amount > 1e-4) {
        this.turn.setFromAxisAngle(
          this.axis.set(lean.y, 0, -lean.x).normalize(),
          amount * this.spec.travel.stick
        );
      } else {
        this.turn.identity();
      }
      node.quaternion.copy(this.turn);
    }
  }

  private stickOf(spec: NodeSpec) {
    return this.input.sticks[spec.part?.slice("stick-".length) as StickId];
  }

  private mixPaints(state: ModelState) {
    const { palette, target, pulse, verdicts, power, hovered } = state;
    for (const id of PART_IDS) {
      const paint = this.paints[id];
      paint.tint.clear();
      paint.glow = 0;
      const verdict = verdicts[id];
      if (verdict) {
        paint.tint.layer(
          palette.verdicts[verdict],
          verdict === "untested" ? 0.4 : 0.72
        );
      }
      if (id === "lightbar" && target !== id && power > 0) {
        paint.tint.layer(palette.active, power * 0.9);
        paint.glow = power * 0.9;
      }
      if (target === id) {
        paint.tint.layer(palette.target, 0.3 + pulse * 0.62);
        paint.glow = Math.max(paint.glow, pulse * 0.9);
      }
      if (hovered === id) {
        paint.tint.layer(palette.active, 0.22);
      }
      if (id in this.input.buttons) {
        const { glow } = this.input.buttons[id as ButtonId];
        // The trigger's gauge already shows its travel; the digital click only adds to it.
        const analog = id === "l2" || id === "r2";
        paint.tint.layer(palette.active, glow * (analog ? 0.4 : 0.95));
        paint.glow = Math.max(paint.glow * (1 - glow), glow);
      }
    }
  }

  private paint(piece: Piece) {
    const { spec, tint, innerTint, materials } = piece;
    for (const material of materials) {
      material.uniforms.uMark.value = piece.mark;
      material.uniforms.uFade.value = piece.fade;
    }
    if (!spec.part) {
      return;
    }
    const outer = this.paints[spec.part];
    const inner = spec.inner ? this.paints[spec.inner] : null;
    tint.value.copy(outer.tint.value);
    if (inner) {
      innerTint.value.copy(inner.tint.value);
    }
    for (const material of materials) {
      material.uniforms.uGlow.value = outer.glow;
      material.uniforms.uInnerGlow.value = inner?.glow ?? 0;
    }
    if (spec.kind === KIND.trigger) {
      innerTint.value.w = this.input.triggers[spec.part as TriggerId];
    }
    if (spec.kind === KIND.stick) {
      const lean = this.stickOf(spec);
      const amount = Math.hypot(lean.x, lean.y);
      materials[0].uniforms.uLean.value.set(
        lean.x / Math.max(amount, 1e-4),
        lean.y / Math.max(amount, 1e-4),
        Math.min(1, Math.max(0, (amount - 0.06) / 0.3))
      );
    }
    if (spec.kind === KIND.touchpad) {
      this.drawFingers(materials[0]);
    }
  }

  private drawFingers(material: ShaderMaterial) {
    const trail = material.uniforms.uTrail.value as Vector3[];
    const heads = material.uniforms.uFingers.value as {
      set: (x: number, y: number, z: number, w: number) => void;
    }[];
    const { pad } = this.spec;
    if (!pad) {
      return;
    }
    const padX = (v: number) => (v * 2 - 1) * pad.halfWidth;
    const padZ = (v: number) => pad.top + v * (pad.bottom - pad.top);
    for (const [f, finger] of this.input.fingers.entries()) {
      const head = finger.trail.at(0);
      heads[f].set(
        padX(head?.x ?? 0),
        padZ(head?.y ?? 0),
        head ? finger.strength : 0,
        0
      );
      for (let i = 0; i < TRAIL_LENGTH; i += 1) {
        const point = finger.trail.at(i);
        const slot = trail[f * TRAIL_LENGTH + i];
        if (i < finger.trail.length && point) {
          slot.set(
            padX(point.x),
            padZ(point.y),
            Math.max(0.001, 1 - point.age)
          );
        } else {
          slot.set(0, 0, 0);
        }
      }
    }
  }

  projectAnchors(
    into: Anchors,
    camera: PerspectiveCamera,
    width: number,
    height: number
  ) {
    for (const probe of this.probes) {
      probe.project(into, camera, width, height);
    }
    if (!into.lightbar?.visible) {
      this.frontLight?.project(into, camera, width, height);
    }
  }

  /** Where the exploded view takes a part. */
  offsetOf(part: PartId, explode: number, into: Vector3) {
    const piece = this.pieces.find(
      ({ spec }) => spec.part === part || spec.inner === part
    );
    return into
      .set(...(piece?.spec.explode ?? [0, 0, 0]))
      .multiplyScalar(explode);
  }

  /** The nearest thing on the ray, if it is a part and not the shell. */
  pick(raycaster: Raycaster): Picked | null {
    const [hit] = raycaster.intersectObject(this.group, true);
    const piece = this.pieces.find(({ node }) => node === hit?.object.parent);
    if (!piece?.spec.part) {
      return null;
    }
    const { part, inner, kind } = piece.spec;
    const button = kind === KIND.stick ? inner : part;
    return {
      button:
        button && button in this.input.buttons ? (button as ButtonId) : null,
      part,
    };
  }

  /** Everything that changes the drawing, to skip identical frames. */
  signature(into: number[]) {
    for (const piece of this.pieces) {
      const { node, tint, innerTint, materials } = piece;
      into.push(
        piece.mark,
        piece.fade,
        ...node.position.toArray(),
        node.quaternion.x,
        node.quaternion.z,
        node.quaternion.w,
        ...tint.value.toArray(),
        ...innerTint.value.toArray()
      );
      if (materials.length > 0) {
        const { uGlow, uInnerGlow } = materials[0].uniforms;
        into.push(uGlow.value, uInnerGlow.value);
      }
    }
    for (const finger of this.input.fingers) {
      into.push(finger.strength);
      for (const p of finger.trail) {
        into.push(p.x, p.y, p.age);
      }
    }
    into.push(...this.group.quaternion.toArray());
  }

  dispose() {
    for (const { node, materials } of this.pieces) {
      for (const child of node.children) {
        if (child instanceof Mesh) {
          child.geometry.dispose();
        }
      }
      for (const material of materials) {
        material.dispose();
      }
    }
    this.lines.geometry.dispose();
    this.assembly.dispose();
  }
}

const assemblyGeometry = (ends: { at: Vector3; offset: Vector3 }[]) => {
  const position: number[] = [];
  const offsets: number[] = [];
  const corners: number[] = [];
  const index: number[] = [];
  for (const { at, offset } of ends) {
    const base = position.length / 3;
    for (const [end, side] of [
      [0, -1],
      [0, 1],
      [1, -1],
      [1, 1],
    ]) {
      position.push(at.x, at.y, at.z);
      offsets.push(offset.x, offset.y, offset.z);
      corners.push(end, side);
    }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(position, 3));
  geometry.setAttribute("offset", new Float32BufferAttribute(offsets, 3));
  geometry.setAttribute("corner", new Float32BufferAttribute(corners, 2));
  geometry.setIndex(index);
  return geometry;
};
