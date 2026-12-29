/** The symbols: drawn in an atlas of our own and projected onto the mesh. */
import sharp from "sharp";

import { add, cross, dot, lerp3, normalize, scale, sub } from "./geometry";
import type { Surface, V3 } from "./geometry";

/** Single-stroke letters on a 4 x 6 grid, in technical lettering style. */
export const LETTERS: Record<string, string> = {
  A: "M0 6L2 0L4 6M.8 4H3.2",
  B: "M0 0V6H2.5C4.7 6 4.7 2.9 2.4 2.9H0M2.4 2.9C4.2 2.9 4.2 0 2.2 0H0",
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
  Y: "M0 0L2 3L4 0M2 3V6",
  Z: "M0 0H4L0 6H4",
  "1": "M.8 1.2L2.4 0V6",
  "2": "M.1 1.6C.1-.5 3.9-.5 3.9 1.6C3.9 3.2 .6 4.4 0 6H4",
};

export const lettering = (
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

/** One symbol of the atlas. */
export interface Art {
  /** x, y, width and height in the atlas, in pixels. */
  box: [number, number, number, number];
  svg: string;
}

/** The symbols one controller carries, drawn on a single black image. */
export interface Atlas {
  width: number;
  height: number;
  art: Record<string, Art>;
}

export const cell = (
  column: number,
  row: number,
  svg: string,
  width = 256,
  height = 256
): Art => ({ box: [column * 256, row * 256, width, height], svg });

export const renderAtlas = ({ art, height, width }: Atlas) => {
  const body = Object.values(art)
    .map(
      ({ box: [x, y], svg }) => `<g transform="translate(${x} ${y})">${svg}</g>`
    )
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/><g fill="none" stroke="#fff" stroke-width="20" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
  return sharp(Buffer.from(svg))
    .greyscale()
    .png({ compressionLevel: 9, palette: true, colours: 16 })
    .toBuffer();
};

export interface Decal {
  /** Name of the symbol in the controller's atlas. */
  art: string;
  center: V3;
  /** Where the face points. */
  facing: V3;
  /** Where the top of the drawing is. */
  up: V3;
  size: [number, number];
}

export interface Corner {
  p: V3;
  n: V3;
  u: number;
  v: number;
}

export const at = (list: number[], i: number): V3 => [
  list[i * 3],
  list[i * 3 + 1],
  list[i * 3 + 2],
];

/** The planes that bound the drawing's box: positive is inside. */
export const BOX_PLANES: ((c: Corner) => number)[] = [
  (c) => c.u,
  (c) => 1 - c.u,
  (c) => c.v,
  (c) => 1 - c.v,
];

export const clip = (polygon: Corner[], inside: (c: Corner) => number) => {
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
export const project = (
  surface: Surface,
  decal: Decal,
  atlas: Atlas,
  into: Surface
) => {
  const facing = normalize(decal.facing);
  const right = normalize(cross(decal.up, facing));
  const up = cross(facing, right);
  const [width, height] = decal.size;
  const [bx, by, bw, bh] = atlas.art[decal.art].box;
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
        Math.min(1, Math.max(0, (bx + c.u * bw) / atlas.width)),
        Math.min(1, Math.max(0, (by + c.v * bh) / atlas.height))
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
