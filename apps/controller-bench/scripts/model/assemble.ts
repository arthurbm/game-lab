/** Turns a controller's meshes into a GLB document. */
import { Document } from "@gltf-transform/core";
import type { Material, Node } from "@gltf-transform/core";
import { quantize } from "@gltf-transform/functions";

import {
  RayMesh,
  add,
  dot,
  normalize,
  readObj,
  scale,
  shade,
  sub,
} from "./geometry";
import type { Mesh, Surface, V3 } from "./geometry";
import { project, renderAtlas } from "./print";
import { subdivide } from "./smooth";
import type { ControllerBuild, PartSpec } from "./types";

const DEFAULT_CREASE = 38;

/** A finished part, before it is packed. The static drawing uses it too. */
export interface Piece {
  name: string;
  pivot: V3;
  surface: Surface;
  marks: Surface | null;
}

const join = (meshes: Mesh[]): Mesh => {
  const [first, ...others] = meshes;
  const joined = {
    positions: [...first.positions],
    triangles: [...first.triangles],
  };
  for (const { positions, triangles } of others) {
    const base = joined.positions.length;
    joined.positions.push(...positions);
    for (const [i, j, k] of triangles) {
      joined.triangles.push([i + base, j + base, k + base]);
    }
  }
  return joined;
};

const readPart = async (folder: string, spec: PartSpec) => {
  const files = [spec.file].flat();
  let mesh = join(
    await Promise.all(files.map((file) => readObj(`${folder}/${file}.obj`)))
  );
  const { offset } = spec;
  if (offset) {
    mesh.positions = mesh.positions.map((p) => add(p, offset));
  }
  for (let level = 0; level < (spec.smooth ?? 0); level += 1) {
    mesh = subdivide(mesh, spec.crease ?? DEFAULT_CREASE);
  }
  return spec.reshape ? spec.reshape(mesh) : mesh;
};

/** Centre of the box around a mesh. */
const middleOf = ({ positions }: Mesh): V3 => {
  const low: V3 = [Infinity, Infinity, Infinity];
  const high: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of positions) {
    for (const axis of [0, 1, 2] as const) {
      low[axis] = Math.min(low[axis], p[axis]);
      high[axis] = Math.max(high[axis], p[axis]);
    }
  }
  return scale(add(low, high), 0.5);
};

/** Direction of a texel in the octahedral map, matching the scene's decoder. */
const OCTA = 24;
const octaDirection = (x: number, y: number): V3 => {
  let u = ((x + 0.5) / OCTA) * 2 - 1;
  let v = ((y + 0.5) / OCTA) * 2 - 1;
  const w = 1 - Math.abs(u) - Math.abs(v);
  if (w < 0) {
    const pu = u;
    u = (1 - Math.abs(v)) * Math.sign(pu);
    v = (1 - Math.abs(pu)) * Math.sign(v);
  }
  return normalize([u, w, v]);
};

/**
 * From which directions the anchor is seen with no other part in front.
 * Computed here so the scene does not have to cast rays every frame.
 */
const bakeVisibility = (everything: RayMesh, point: V3, normal: V3) => {
  const bits = new Uint8Array((OCTA * OCTA) / 8);
  const origin = add(point, scale(normal, 0.012));
  for (let i = 0; i < OCTA * OCTA; i += 1) {
    const direction = octaDirection(i % OCTA, Math.floor(i / OCTA));
    if (dot(direction, normal) < 0.02) {
      continue;
    }
    if (!everything.cast(origin, direction, true)) {
      // oxlint-disable-next-line no-bitwise -- this is a bit mask
      bits[i >> 3] |= 1 << (i & 7);
    }
  }
  return Buffer.from(bits).toString("base64");
};

const bakeAnchors = (
  specs: NonNullable<PartSpec["anchors"]>,
  own: RayMesh,
  everything: RayMesh,
  pivot: V3
) => {
  const anchors: Record<string, unknown> = {};
  for (const [id, { from, facing }] of Object.entries(specs)) {
    const out = normalize(facing);
    const hit = own.cast(add(from, scale(out, 0.3)), scale(out, -1));
    if (!hit) {
      throw new Error(`The anchor of "${id}" missed the part`);
    }
    anchors[id] = {
      position: sub(hit.point, pivot).map((c) => +c.toFixed(5)),
      normal: hit.normal.map((c) => +c.toFixed(4)),
      visibility: bakeVisibility(everything, hit.point, hit.normal),
    };
  }
  return anchors;
};

const printMarks = (
  { decals }: PartSpec,
  build: ControllerBuild,
  surface: Surface,
  own: RayMesh
): Surface | null => {
  if (!decals) {
    return null;
  }
  const marks: Surface = { positions: [], normals: [], uvs: [], indices: [] };
  for (const decal of decals) {
    // Recentre on the surface, to keep the projection box shallow.
    const facing = normalize(decal.facing);
    const hit = own.cast(
      add(decal.center, scale(facing, 0.3)),
      scale(facing, -1)
    );
    project(
      surface,
      hit ? { ...decal, center: hit.point } : decal,
      build.atlas,
      marks
    );
  }
  return marks;
};

export const assemble = async (
  id: string,
  folder: string,
  build: ControllerBuild
) => {
  const meshes = new Map(
    await Promise.all(
      Object.entries(build.parts).map(
        async ([name, spec]) => [name, await readPart(folder, spec)] as const
      )
    )
  );
  const meshOf = (name: string) => {
    const mesh = meshes.get(name);
    if (!mesh) {
      throw new Error(`No mesh for "${name}"`);
    }
    return mesh;
  };
  const everything = new RayMesh([...meshes.values()]);

  const document = new Document();
  const buffer = document.createBuffer();
  const scene = document.createScene(id);
  const root = document.createNode(id);
  scene.addChild(root);

  const plastic = document
    .createMaterial("plastic")
    .setBaseColorFactor([0.9, 0.88, 0.82, 1])
    .setRoughnessFactor(0.9)
    .setMetallicFactor(0)
    .setDoubleSided(true);
  const light = document
    .createMaterial("light")
    .setBaseColorFactor([0.3, 0.55, 0.95, 1])
    .setEmissiveFactor([0.2, 0.4, 0.8])
    .setMetallicFactor(0)
    .setDoubleSided(true);
  const atlas = await renderAtlas(build.atlas);
  const print = document
    .createMaterial("print")
    .setBaseColorTexture(
      document
        .createTexture("print")
        .setImage(new Uint8Array(atlas))
        .setMimeType("image/png")
    )
    .setMetallicFactor(0)
    .setAlphaMode("MASK");

  const addMesh = (
    parent: Node,
    name: string,
    surface: Surface,
    pivot: V3,
    material: Material
  ) => {
    const positions = new Float32Array(surface.positions);
    for (let i = 0; i < positions.length; i += 1) {
      positions[i] -= pivot[i % 3];
    }
    const primitive = document
      .createPrimitive()
      .setMaterial(material)
      .setAttribute(
        "POSITION",
        document
          .createAccessor()
          .setType("VEC3")
          .setArray(positions)
          .setBuffer(buffer)
      )
      .setAttribute(
        "NORMAL",
        document
          .createAccessor()
          .setType("VEC3")
          .setArray(new Float32Array(surface.normals))
          .setBuffer(buffer)
      )
      .setIndices(
        document
          .createAccessor()
          .setType("SCALAR")
          .setArray(
            positions.length / 3 > 65_535
              ? new Uint32Array(surface.indices)
              : new Uint16Array(surface.indices)
          )
          .setBuffer(buffer)
      );
    if (surface.uvs) {
      primitive.setAttribute(
        "TEXCOORD_0",
        document
          .createAccessor()
          .setType("VEC2")
          .setArray(new Float32Array(surface.uvs))
          .setBuffer(buffer)
      );
    }
    // The mesh sits in a child node: quantization changes that node's transform
    // and the part's pivot stays intact.
    parent.addChild(
      document
        .createNode(name)
        .setMesh(document.createMesh(name).addPrimitive(primitive))
    );
  };

  const pieces: Piece[] = [];
  for (const [name, spec] of Object.entries(build.parts)) {
    const mesh = meshOf(name);
    const pivot =
      spec.pivot === "middle" ? middleOf(mesh) : (spec.pivot ?? [0, 0, 0]);
    const surface = shade(mesh, spec.crease ?? DEFAULT_CREASE);
    const node = document.createNode(name).setTranslation(pivot);
    root.addChild(node);
    addMesh(node, `${name}-mesh`, surface, pivot, spec.light ? light : plastic);

    const own = new RayMesh([mesh]);
    const marks = printMarks(spec, build, surface, own);
    if (marks) {
      addMesh(node, `${name}-print`, marks, pivot, print);
    }
    if (spec.anchors) {
      node.setExtras({
        anchors: bakeAnchors(spec.anchors, own, everything, pivot),
      });
    }
    pieces.push({ marks, name, pivot, surface });
  }

  for (const [name, extra] of Object.entries(build.extras?.(meshOf) ?? {})) {
    const surface = shade(extra.mesh, extra.crease);
    const node = document.createNode(name).setTranslation(extra.pivot);
    root.addChild(node);
    addMesh(
      node,
      `${name}-mesh`,
      surface,
      extra.pivot,
      extra.light ? light : plastic
    );
    pieces.push({ marks: null, name, pivot: extra.pivot, surface });
  }

  document.getRoot().getAsset().copyright = build.copyright;
  await document.transform(
    quantize({
      quantizationVolume: "mesh",
      quantizeNormal: 12,
      quantizePosition: 14,
      quantizeTexcoord: 14,
    })
  );
  return { atlas, document, pieces };
};
