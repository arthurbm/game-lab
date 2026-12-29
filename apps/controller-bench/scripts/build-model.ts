/**
 * Turns the DualShock 4 OBJ files (albertolicea00 / larf, CC BY 4.0) into a
 * single GLB, with one node per part.
 *
 *   bun scripts/build-model.ts <folder with the .obj files> [output.glb]
 *
 * The original textures are not used: they carried trademarks and were blurry
 * up close. Instead, the symbols and markings are drawn here in an atlas of
 * our own and projected onto the mesh.
 */
import { Document, NodeIO } from "@gltf-transform/core";
import type { Material, Node } from "@gltf-transform/core";
import { KHRMeshQuantization } from "@gltf-transform/extensions";
import { quantize } from "@gltf-transform/functions";
import sharp from "sharp";

type V3 = [number, number, number];
type Tri = [number, number, number];

interface Mesh {
  positions: V3[];
  triangles: Tri[];
}

interface Surface {
  positions: number[];
  normals: number[];
  uvs?: number[];
  indices: number[];
}

const [source, output = "public/models/dualshock4.glb"] = process.argv.slice(2);
if (!source) {
  console.error(
    "Usage: bun scripts/build-model.ts <folder with the .obj files> [output]"
  );
  process.exit(1);
}

// --- Vectors ---------------------------------------------------------------

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normalize = (a: V3): V3 => {
  const length = Math.hypot(...a);
  return length > 0 ? scale(a, 1 / length) : [0, 1, 0];
};
const lerp3 = (a: V3, b: V3, t: number): V3 => add(a, scale(sub(b, a), t));

// --- Reading and normals ------------------------------------------------------

/** Reads only positions and faces, welding the vertices duplicated by seams. */
const readObj = async (name: string): Promise<Mesh> => {
  const text = await Bun.file(`${source}/${name}.obj`).text();
  const positions: V3[] = [];
  const triangles: Tri[] = [];
  const remap: number[] = [];
  const seen = new Map<string, number>();
  for (const line of text.split("\n")) {
    const fields = line.trim().split(/\s+/u);
    if (fields[0] === "v") {
      const p = fields.slice(1, 4).map(Number) as V3;
      if (!p.every(Number.isFinite)) {
        throw new Error(`${name}: bad vertex`);
      }
      const key = p.map((c) => Math.round(c * 1e5)).join(",");
      let index = seen.get(key);
      if (index === undefined) {
        index = positions.push(p) - 1;
        seen.set(key, index);
      }
      remap.push(index);
    } else if (fields[0] === "f") {
      const f = fields
        .slice(1)
        .map((s) => remap[Number(s.split("/", 1)[0]) - 1]);
      for (let i = 2; i < f.length; i += 1) {
        const tri: Tri = [f[0], f[i - 1], f[i]];
        if (new Set(tri).size === 3) {
          triangles.push(tri);
        }
      }
    }
  }
  return { positions, triangles };
};

/**
 * Smooth normals, weighted by angle, broken where the fold exceeds `crease`
 * degrees. Vertices split only where there is a break.
 */
const shade = ({ positions, triangles }: Mesh, crease: number): Surface => {
  const limit = Math.cos((crease * Math.PI) / 180);
  const faceNormals = triangles.map(([a, b, c]) =>
    normalize(
      cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]))
    )
  );
  const around: { face: number; angle: number }[][] = positions.map(() => []);
  for (const [face, tri] of triangles.entries()) {
    for (let k = 0; k < 3; k += 1) {
      const p = positions[tri[k]];
      const u = normalize(sub(positions[tri[(k + 1) % 3]], p));
      const v = normalize(sub(positions[tri[(k + 2) % 3]], p));
      const angle = Math.acos(Math.min(1, Math.max(-1, dot(u, v))));
      around[tri[k]].push({ face, angle });
    }
  }
  const surface: Surface = { positions: [], normals: [], indices: [] };
  const seen = new Map<string, number>();
  for (const [face, tri] of triangles.entries()) {
    for (const vertex of tri) {
      let sum: V3 = [0, 0, 0];
      for (const other of around[vertex]) {
        if (dot(faceNormals[face], faceNormals[other.face]) >= limit) {
          sum = add(sum, scale(faceNormals[other.face], other.angle));
        }
      }
      const n = normalize(sum);
      const key = `${vertex}:${n.map((c) => Math.round(c * 500)).join(",")}`;
      let index = seen.get(key);
      if (index === undefined) {
        index = surface.positions.length / 3;
        surface.positions.push(...positions[vertex]);
        surface.normals.push(...n);
        seen.set(key, index);
      }
      surface.indices.push(index);
    }
  }
  return surface;
};

// --- Rays ------------------------------------------------------------------

interface Hit {
  distance: number;
  point: V3;
  normal: V3;
}

const CHUNK = 48 * 9;

class RayMesh {
  private readonly data: Float64Array;
  /** Bounding sphere of each block of triangles: x, y, z, radius². */
  private readonly bounds: [number, number, number, number][] = [];

  constructor(meshes: Mesh[]) {
    const flat: number[] = [];
    for (const { positions, triangles } of meshes) {
      for (const [a, b, c] of triangles) {
        flat.push(
          ...positions[a],
          ...sub(positions[b], positions[a]),
          ...sub(positions[c], positions[a])
        );
      }
    }
    this.data = new Float64Array(flat);
    for (let start = 0; start < flat.length; start += CHUNK) {
      const corners: V3[] = [];
      for (let i = start; i < Math.min(start + CHUNK, flat.length); i += 9) {
        const a: V3 = [flat[i], flat[i + 1], flat[i + 2]];
        corners.push(
          a,
          add(a, [flat[i + 3], flat[i + 4], flat[i + 5]]),
          add(a, [flat[i + 6], flat[i + 7], flat[i + 8]])
        );
      }
      let sum: V3 = [0, 0, 0];
      for (const corner of corners) {
        sum = add(sum, corner);
      }
      const center = scale(sum, 1 / corners.length);
      const radius = Math.max(
        ...corners.map((c) => Math.hypot(...sub(c, center)))
      );
      this.bounds.push([...center, radius * radius * 1.0001]);
    }
  }

  cast(origin: V3, direction: V3, any = false): Hit | null {
    const d = this.data;
    const [dx, dy, dz] = direction;
    let best = Infinity;
    let bestAt = -1;
    for (let i = 0; i < d.length; i += 9) {
      if (i % CHUNK === 0) {
        const [cx, cy, cz, radius2] = this.bounds[i / CHUNK];
        const ox = cx - origin[0];
        const oy = cy - origin[1];
        const oz = cz - origin[2];
        const along = ox * dx + oy * dy + oz * dz;
        const away2 = ox * ox + oy * oy + oz * oz - along * along;
        if (away2 > radius2) {
          i += CHUNK - 9;
          continue;
        }
      }
      const e1x = d[i + 3];
      const e1y = d[i + 4];
      const e1z = d[i + 5];
      const e2x = d[i + 6];
      const e2y = d[i + 7];
      const e2z = d[i + 8];
      const px = dy * e2z - dz * e2y;
      const py = dz * e2x - dx * e2z;
      const pz = dx * e2y - dy * e2x;
      const det = e1x * px + e1y * py + e1z * pz;
      if (det > -1e-12 && det < 1e-12) {
        continue;
      }
      const inv = 1 / det;
      const tx = origin[0] - d[i];
      const ty = origin[1] - d[i + 1];
      const tz = origin[2] - d[i + 2];
      const u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) {
        continue;
      }
      const qx = ty * e1z - tz * e1y;
      const qy = tz * e1x - tx * e1z;
      const qz = tx * e1y - ty * e1x;
      const v = (dx * qx + dy * qy + dz * qz) * inv;
      if (v < 0 || u + v > 1) {
        continue;
      }
      const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
      if (t > 1e-5 && t < best) {
        best = t;
        bestAt = i;
        if (any) {
          break;
        }
      }
    }
    if (bestAt < 0) {
      return null;
    }
    const e1: V3 = [d[bestAt + 3], d[bestAt + 4], d[bestAt + 5]];
    const e2: V3 = [d[bestAt + 6], d[bestAt + 7], d[bestAt + 8]];
    let normal = normalize(cross(e1, e2));
    if (dot(normal, direction) > 0) {
      normal = scale(normal, -1);
    }
    return {
      distance: best,
      point: add(origin, scale(direction, best)),
      normal,
    };
  }
}

// --- Atlas of markings -------------------------------------------------------

const ATLAS = { width: 2048, height: 1024 };

/** Single-stroke letters on a 4 x 6 grid, in technical lettering style. */
const LETTERS: Record<string, string> = {
  A: "M0 6L2 0L4 6M.8 4H3.2",
  E: "M4 0H0V6H4M0 3H3.2",
  H: "M0 0V6M4 0V6M0 3H4",
  I: "M2 0V6",
  L: "M0 0V6H4",
  N: "M0 6V0L4 6V0",
  O: "M2 0C-.6 0-.6 6 2 6S4.6 0 2 0",
  P: "M0 6V0H2.4C4.6 0 4.6 3.2 2.4 3.2H0",
  R: "M0 6V0H2.4C4.6 0 4.6 3.2 2.4 3.2H0M2.2 3.2L4 6",
  S: "M3.9 1.2C3.6-.4 .2-.4 .2 1.6C.2 3.4 4 2.6 4 4.5C4 6.4 .3 6.4 0 4.7",
  T: "M0 0H4M2 0V6",
  X: "M0 0L4 6M4 0L0 6",
  "1": "M.8 1.2L2.4 0V6",
  "2": "M.1 1.6C.1-.5 3.9-.5 3.9 1.6C3.9 3.2 .6 4.4 0 6H4",
};

const lettering = (
  text: string,
  cx: number,
  cy: number,
  height: number,
  stroke: number
) => {
  const unit = height / 6;
  const advance = 5.8;
  const width = text.length * advance - (advance - 4);
  const start = cx - (width * unit) / 2;
  return [...text]
    .map(
      (letter, i) =>
        `<path transform="translate(${start + i * advance * unit} ${cy - height / 2}) scale(${unit})" stroke-width="${stroke / unit}" d="${LETTERS[letter]}"/>`
    )
    .join("");
};

interface Art {
  /** x, y, width and height in the atlas, in pixels. */
  box: [number, number, number, number];
  svg: string;
}

const cell = (
  column: number,
  row: number,
  svg: string,
  width = 256,
  height = 256
): Art => ({ box: [column * 256, row * 256, width, height], svg });

const speakerHoles = [5, 4, 3]
  .flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => {
      const x = 256 + (i - (count - 1) / 2) * 92;
      return `<circle cx="${x}" cy="${48 + row * 80}" r="25" fill="#fff" stroke="none"/>`;
    })
  )
  .join("");

const barcode = Array.from({ length: 46 }, (_, i) => {
  const thick = [5, 9, 5, 13, 5, 7][(i * 7) % 6];
  return `<rect x="${330 + i * 14.6}" y="150" width="${thick * 0.62}" height="58" fill="#fff" stroke="none"/>`;
}).join("");

const ART = {
  triangle: cell(0, 0, `<path d="M128 34L222 196H34Z"/>`),
  circle: cell(1, 0, `<circle cx="128" cy="128" r="88"/>`),
  cross: cell(2, 0, `<path d="M50 50L206 206M206 50L50 206"/>`),
  square: cell(3, 0, `<rect x="48" y="48" width="160" height="160"/>`),
  ps: cell(
    4,
    0,
    `<circle cx="128" cy="128" r="76" stroke-width="22"/><circle cx="128" cy="128" r="20" fill="#fff" stroke="none"/>`
  ),
  arrow: cell(
    5,
    0,
    `<path d="M128 50L226 206H30Z" fill="#fff" stroke="none"/>`
  ),
  screw: cell(
    6,
    0,
    `<circle cx="128" cy="128" r="112" stroke-width="12"/><circle cx="128" cy="128" r="78" stroke-width="9"/><path d="M128 84V172M84 128H172" stroke-width="22"/>`
  ),
  hole: cell(
    7,
    0,
    `<circle cx="128" cy="128" r="80" fill="#fff" stroke="none"/>`
  ),
  l1: cell(0, 1, lettering("L1", 128, 128, 126, 18)),
  r1: cell(1, 1, lettering("R1", 128, 128, 126, 18)),
  l2: cell(2, 1, lettering("L2", 128, 128, 126, 18)),
  r2: cell(3, 1, lettering("R2", 128, 128, 126, 18)),
  speaker: cell(4, 1, speakerHoles, 512),
  ext: cell(6, 1, lettering("EXT", 128, 128, 90, 15)),
  headphones: cell(
    7,
    1,
    `<path stroke-width="18" d="M50 170V128A78 78 0 0 1 206 128V170"/><rect x="40" y="140" width="34" height="70" rx="12" fill="#fff"/><rect x="182" y="140" width="34" height="70" rx="12" fill="#fff"/>`
  ),
  share: cell(0, 2, lettering("SHARE", 256, 128, 104, 17), 512),
  options: cell(2, 2, lettering("OPTIONS", 256, 128, 74, 12), 512),
  label: cell(
    4,
    2,
    `<rect x="10" y="10" width="1004" height="236" rx="16" stroke-width="7"/><path stroke-width="7" d="M44 54H300M44 88H240M44 122H270M44 208H200"/><rect x="330" y="48" width="180" height="66" rx="8" stroke-width="7"/><circle cx="960" cy="80" r="26" stroke-width="7"/>${barcode}`,
    1024
  ),
} satisfies Record<string, Art>;

type ArtName = keyof typeof ART;

const renderAtlas = () => {
  const body = Object.values(ART)
    .map(
      ({ box: [x, y], svg }: Art) =>
        `<g transform="translate(${x} ${y})">${svg}</g>`
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ATLAS.width}" height="${ATLAS.height}"><rect width="100%" height="100%" fill="#000"/><g fill="none" stroke="#fff" stroke-width="20" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
  return sharp(Buffer.from(svg))
    .greyscale()
    .png({ compressionLevel: 9, palette: true, colours: 16 })
    .toBuffer();
};

// --- Projecting markings onto the mesh ----------------------------------------

interface Decal {
  art: ArtName;
  center: V3;
  /** Where the face points. */
  facing: V3;
  /** Where the top of the drawing is. */
  up: V3;
  size: [number, number];
}

interface Corner {
  p: V3;
  n: V3;
  u: number;
  v: number;
}

const at = (list: number[], i: number): V3 => [
  list[i * 3],
  list[i * 3 + 1],
  list[i * 3 + 2],
];

/** The planes that bound the drawing's box: positive is inside. */
const BOX_PLANES: ((c: Corner) => number)[] = [
  (c) => c.u,
  (c) => 1 - c.u,
  (c) => c.v,
  (c) => 1 - c.v,
];

const clip = (polygon: Corner[], inside: (c: Corner) => number) => {
  const next: Corner[] = [];
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    const da = inside(a);
    const db = inside(b);
    if (da >= 0) {
      next.push(a);
    }
    if (da >= 0 !== db >= 0) {
      const s = da / (da - db);
      next.push({
        n: normalize(lerp3(a.n, b.n, s)),
        p: lerp3(a.p, b.p, s),
        u: a.u + (b.u - a.u) * s,
        v: a.v + (b.v - a.v) * s,
      });
    }
  }
  return next;
};

/** Clips the surface to the drawing's box and gives it UV coordinates. */
const project = (surface: Surface, decal: Decal, into: Surface) => {
  const facing = normalize(decal.facing);
  const right = normalize(cross(decal.up, facing));
  const up = cross(facing, right);
  const [width, height] = decal.size;
  const [bx, by, bw, bh] = ART[decal.art].box;
  const before = into.indices.length;
  for (let t = 0; t < surface.indices.length; t += 3) {
    let polygon: Corner[] = [0, 1, 2].map((k) => {
      const p = at(surface.positions, surface.indices[t + k]);
      const local = sub(p, decal.center);
      return {
        p,
        n: at(surface.normals, surface.indices[t + k]),
        u: dot(local, right) / width + 0.5,
        v: 0.5 - dot(local, up) / height,
      };
    });
    if (polygon.some((c) => dot(c.n, facing) < 0.15)) {
      continue;
    }
    if (
      polygon.some((c) => Math.abs(dot(sub(c.p, decal.center), facing)) > 0.12)
    ) {
      continue;
    }
    for (const inside of BOX_PLANES) {
      polygon = clip(polygon, inside);
    }
    if (polygon.length < 3) {
      continue;
    }
    const base = into.positions.length / 3;
    for (const c of polygon) {
      into.positions.push(...add(c.p, scale(c.n, 0.0012)));
      into.normals.push(...c.n);
      into.uvs?.push(
        Math.min(1, Math.max(0, (bx + c.u * bw) / ATLAS.width)),
        Math.min(1, Math.max(0, (by + c.v * bh) / ATLAS.height))
      );
    }
    for (let i = 2; i < polygon.length; i += 1) {
      into.indices.push(base, base + i - 1, base + i);
    }
  }
  if (into.indices.length === before) {
    throw new Error(`Marking "${decal.art}" found no surface`);
  }
};

// --- Parts --------------------------------------------------------------------

const UP: V3 = [0, 1, 0];
const AWAY: V3 = [0, 0, -1];
const BACK: V3 = [0, 0.1, -1];

interface PartSpec {
  file: string;
  pivot?: V3;
  /** The OBJ already comes with its origin at the pivot. */
  local?: boolean;
  crease?: number;
  /** Where the callout line touches the part: point and outgoing direction. */
  anchors?: Record<string, { from: V3; facing: V3 }>;
  decals?: Decal[];
}

const faceButton = (
  file: string,
  id: "cross" | "circle" | "square" | "triangle",
  x: number,
  z: number
): PartSpec => ({
  file,
  pivot: [x, 0.2, z],
  anchors: { [id]: { from: [x, 0.235, z], facing: UP } },
  decals: [
    {
      art: id,
      center: [x, 0.235, z],
      facing: UP,
      up: AWAY,
      size: [0.1, 0.1],
    },
  ],
});

const dpad = (file: string, id: string, x: number, z: number): PartSpec => ({
  file,
  pivot: [x, 0.19, z],
  anchors: { [id]: { from: [x, 0.23, z], facing: UP } },
});

const LEFT_STICK: V3 = [-0.329827, 0.133103, 0.118716];
const RIGHT_STICK: V3 = [0.329719, 0.133103, 0.119022];
const LEFT_TRIGGER: V3 = [-0.630008, -0.0907326, -0.379684];
const RIGHT_TRIGGER: V3 = [0.630458, -0.0907326, -0.379108];

const stick = (
  file: string,
  pivot: V3,
  click: string,
  id: string,
  side: number
): PartSpec => ({
  file,
  pivot,
  local: true,
  anchors: {
    [click]: { from: add(pivot, [0, 0.18, 0]), facing: UP },
    [id]: { from: add(pivot, [0.098 * side, 0.19, 0.02]), facing: UP },
  },
});

const shoulder = (
  file: string,
  id: "l1" | "r1" | "l2" | "r2",
  pivot: V3,
  target: V3,
  local: boolean
): PartSpec => ({
  file,
  pivot,
  local,
  anchors: { [id]: { from: target, facing: BACK } },
  decals: [
    {
      art: id,
      center: target,
      facing: id.endsWith("1") ? [0, 0.45, -1] : [0, 0.1, -1],
      up: [0, -1, 0],
      size: [0.1, 0.1],
    },
  ],
});

const PARTS: Record<string, PartSpec> = {
  "shell-top": {
    file: "top_shell",
    crease: 55,
    decals: [
      ...(
        [
          [-0.455, -0.164, [1, 0, 0]],
          [-0.825, -0.164, [-1, 0, 0]],
          [-0.64, -0.362, [0, 0, -1]],
          [-0.64, 0.022, [0, 0, 1]],
        ] as [number, number, V3][]
      ).map(([x, z, up]): Decal => ({
        art: "arrow",
        center: [x, 0.209, z],
        facing: UP,
        up,
        size: [0.026, 0.026],
      })),
      {
        art: "speaker",
        center: [0, 0.193, 0.009],
        facing: [0, 1, 0.15],
        up: AWAY,
        size: [0.178, 0.089],
      },
      {
        art: "share",
        center: [-0.421, 0.172, -0.44],
        facing: [0, 0.75, -0.65],
        up: [0, -0.65, -0.75],
        size: [0.085, 0.0425],
      },
      {
        art: "options",
        center: [0.421, 0.172, -0.44],
        facing: [0, 0.75, -0.65],
        up: [0, -0.65, -0.75],
        size: [0.12, 0.06],
      },
    ],
  },
  "shell-bottom": {
    file: "bottom_shell",
    crease: 55,
    decals: [
      ...(
        [
          [-0.839, -0.479, 0.563],
          [-0.473, -0.192, -0.236],
          [0.471, -0.192, -0.235],
          [0.837, -0.479, 0.562],
        ] as V3[]
      ).map((center): Decal => ({
        art: "screw",
        center,
        facing: [0, -1, 0],
        up: AWAY,
        size: [0.062, 0.062],
      })),
      {
        art: "hole",
        center: [-0.358, -0.191, -0.311],
        facing: [0, -1, 0],
        up: AWAY,
        size: [0.024, 0.024],
      },
      {
        art: "label",
        center: [0, -0.181, 0.063],
        facing: [0, -1, 0.12],
        up: AWAY,
        size: [0.66, 0.165],
      },
      {
        art: "ext",
        center: [-0.04, 0.036, 0.267],
        facing: [0, 0.12, 1],
        up: UP,
        size: [0.052, 0.052],
      },
      {
        art: "headphones",
        center: [0.068, 0.036, 0.267],
        facing: [0, 0.12, 1],
        up: UP,
        size: [0.032, 0.032],
      },
    ],
  },
  ports: { file: "details" },
  triangle: faceButton("y_button", "triangle", 0.6405, -0.312),
  circle: faceButton("b_button", "circle", 0.789, -0.163),
  cross: faceButton("a_button", "cross", 0.6405, -0.0105),
  square: faceButton("x_button", "square", 0.4885, -0.163),
  dpadUp: dpad("dpad_up", "dpadUp", -0.64, -0.265),
  dpadDown: dpad("dpad_down", "dpadDown", -0.64, -0.062),
  dpadLeft: dpad("dpad_left", "dpadLeft", -0.742, -0.163),
  dpadRight: dpad("dpad_right", "dpadRight", -0.538, -0.163),
  share: {
    file: "back_button",
    pivot: [-0.421, 0.17, -0.365],
    anchors: { share: { from: [-0.421, 0.2, -0.365], facing: UP } },
  },
  options: {
    file: "start_button",
    pivot: [0.4215, 0.17, -0.365],
    anchors: { options: { from: [0.4215, 0.2, -0.365], facing: UP } },
  },
  ps: {
    file: "guide_button",
    pivot: [0, 0.145, 0.1275],
    anchors: { ps: { from: [0, 0.18, 0.1275], facing: UP } },
    decals: [
      {
        art: "ps",
        center: [0, 0.175, 0.1275],
        facing: [0, 1, 0.2],
        up: AWAY,
        size: [0.088, 0.088],
      },
    ],
  },
  touchpad: {
    file: "touchpad",
    pivot: [0, 0.19, -0.43],
    anchors: {
      touchpad: { from: [0.2, 0.2, -0.125], facing: UP },
      "touch-surface": { from: [-0.16, 0.2, -0.27], facing: UP },
    },
  },
  l1: shoulder(
    "left_bumper",
    "l1",
    [-0.63, 0.03, -0.43],
    [-0.63, 0.045, -0.54],
    false
  ),
  r1: shoulder(
    "right_bumper",
    "r1",
    [0.63, 0.03, -0.43],
    [0.63, 0.045, -0.54],
    false
  ),
  l2: shoulder("left_trigger", "l2", LEFT_TRIGGER, [-0.63, -0.18, -0.52], true),
  r2: shoulder(
    "right_trigger",
    "r2",
    RIGHT_TRIGGER,
    [0.63, -0.18, -0.52],
    true
  ),
  "stick-left": stick("left_stick", LEFT_STICK, "l3", "stick-left", -1),
  "stick-right": stick("right_stick", RIGHT_STICK, "r3", "stick-right", 1),
  lightbar: {
    file: "extra",
    pivot: [0, -0.08, -0.41],
    anchors: { lightbar: { from: [0, -0.07, -0.43], facing: [0, 0, -1] } },
  },
};

// --- Assembly ------------------------------------------------------------------

const readPart = async (spec: PartSpec) => {
  const mesh = await readObj(spec.file);
  if (spec.local && spec.pivot) {
    const { pivot } = spec;
    mesh.positions = mesh.positions.map((p) => add(p, pivot));
  }
  return mesh;
};

const meshes = new Map(
  await Promise.all(
    Object.entries(PARTS).map(
      async ([name, spec]) => [name, await readPart(spec)] as const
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

/** The v2 has a light strip at the top of the touchpad, missing in the model. */
const buildLightStrip = (): Mesh => {
  const pad = new RayMesh([meshOf("touchpad")]);
  const columns = 48;
  const rows = [-0.4205, -0.4125, -0.4045];
  const half = 0.262;
  const mesh: Mesh = { positions: [], triangles: [] };
  for (const [row, z] of rows.entries()) {
    for (let i = 0; i <= columns; i += 1) {
      // Rounded ends: the outer rows are slightly shorter.
      const reach = row === 1 ? half : half - 0.006;
      const x = -reach + (2 * reach * i) / columns;
      const hit = pad.cast([x, 1, z], [0, -1, 0]);
      if (!hit) {
        throw new Error("The light strip left the touchpad");
      }
      mesh.positions.push([x, hit.point[1] + 0.0025, z]);
      if (row > 0 && i > 0) {
        const c = row * (columns + 1) + i;
        const a = c - columns - 1;
        mesh.triangles.push([a - 1, c - 1, a], [a, c - 1, c]);
      }
    }
  }
  return mesh;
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

const everything = new RayMesh([...meshes.values()]);

/**
 * From which directions the anchor is seen with no other part in front.
 * Computed here so the scene does not have to cast rays every frame.
 */
const bakeVisibility = (point: V3, normal: V3) => {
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

const document = new Document();
const buffer = document.createBuffer();
const scene = document.createScene("dualshock4");
const root = document.createNode("dualshock4");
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
const atlas = await renderAtlas();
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

let triangleCount = 0;
for (const [name, spec] of Object.entries(PARTS)) {
  const mesh = meshOf(name);
  const pivot = spec.pivot ?? [0, 0, 0];
  const surface = shade(mesh, spec.crease ?? 38);
  triangleCount += surface.indices.length / 3;
  const node = document.createNode(name).setTranslation(pivot);
  root.addChild(node);
  addMesh(
    node,
    `${name}-mesh`,
    surface,
    pivot,
    name === "lightbar" ? light : plastic
  );

  if (spec.decals) {
    const marks: Surface = { positions: [], normals: [], uvs: [], indices: [] };
    const own = new RayMesh([mesh]);
    for (const decal of spec.decals) {
      // Recentre on the surface, to keep the projection box shallow.
      const facing = normalize(decal.facing);
      const hit = own.cast(
        add(decal.center, scale(facing, 0.3)),
        scale(facing, -1)
      );
      project(surface, hit ? { ...decal, center: hit.point } : decal, marks);
    }
    addMesh(node, `${name}-print`, marks, pivot, print);
  }

  if (spec.anchors) {
    const own = new RayMesh([mesh]);
    const anchors: Record<string, unknown> = {};
    for (const [id, { from, facing }] of Object.entries(spec.anchors)) {
      const out = normalize(facing);
      const hit = own.cast(add(from, scale(out, 0.3)), scale(out, -1));
      if (!hit) {
        throw new Error(`The anchor of "${id}" missed the part`);
      }
      anchors[id] = {
        position: sub(hit.point, pivot).map((c) => +c.toFixed(5)),
        normal: hit.normal.map((c) => +c.toFixed(4)),
        visibility: bakeVisibility(hit.point, hit.normal),
      };
    }
    node.setExtras({ anchors });
  }
}

const strip = shade(buildLightStrip(), 60);
const stripPivot: V3 = [0, 0.19, -0.4125];
const stripNode = document.createNode("light-strip").setTranslation(stripPivot);
root.addChild(stripNode);
addMesh(stripNode, "light-strip-mesh", strip, stripPivot, light);

document.getRoot().getAsset().copyright =
  "albertolicea00 and larf, CC BY 4.0. Modified; see ATTRIBUTION.txt";
await document.transform(
  quantize({
    quantizePosition: 14,
    quantizeNormal: 12,
    quantizeTexcoord: 14,
    quantizationVolume: "mesh",
  })
);

const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
await io.write(output, document);
console.log(
  `${output}: ${(Bun.file(output).size / 1024).toFixed(0)} KB, ${triangleCount} triangles, atlas ${(atlas.length / 1024).toFixed(0)} KB`
);
console.log(
  root
    .listChildren()
    .map((n) => n.getName())
    .join(", ")
);
