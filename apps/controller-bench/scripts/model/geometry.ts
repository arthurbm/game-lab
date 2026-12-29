/** Vectors, meshes, normals and ray casting for the model scripts. */

export type V3 = [number, number, number];
export type Tri = [number, number, number];

export interface Mesh {
  positions: V3[];
  triangles: Tri[];
}

export interface Surface {
  positions: number[];
  normals: number[];
  uvs?: number[];
  indices: number[];
}

export const add = (a: V3, b: V3): V3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const sub = (a: V3, b: V3): V3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const scale = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const normalize = (a: V3): V3 => {
  const length = Math.hypot(...a);
  return length > 0 ? scale(a, 1 / length) : [0, 1, 0];
};
export const lerp3 = (a: V3, b: V3, t: number): V3 =>
  add(a, scale(sub(b, a), t));

/** Reads only positions and faces, welding the vertices duplicated by seams. */
export const readObj = async (path: string): Promise<Mesh> => {
  const text = await Bun.file(path).text();
  const positions: V3[] = [];
  const triangles: Tri[] = [];
  const remap: number[] = [];
  const seen = new Map<string, number>();
  for (const line of text.split("\n")) {
    const fields = line.trim().split(/\s+/u);
    if (fields[0] === "v") {
      const p = fields.slice(1, 4).map(Number) as V3;
      if (!p.every(Number.isFinite)) {
        throw new Error(`${path}: bad vertex`);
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
export const shade = (
  { positions, triangles }: Mesh,
  crease: number
): Surface => {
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

export interface Hit {
  distance: number;
  point: V3;
  normal: V3;
}

export const CHUNK = 48 * 9;

export class RayMesh {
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
