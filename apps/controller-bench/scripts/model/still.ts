/**
 * The controller at rest as a small SVG: the same pose, tones and symbols as
 * the scene's first frame, traced from a software rendering of the mesh.
 */
import sharp from "sharp";

import { KIND } from "../../src/scene/models/types";
import type { SceneModel } from "../../src/scene/models/types";
import type { Piece } from "./assemble";
import { cross, dot, normalize, scale, sub } from "./geometry";
import type { Surface, V3 } from "./geometry";

/** Must match the viewBox in src/scene/controller-still.tsx. */
const VIEW = { height: 740, width: 1180 };
/** Pixels rendered per unit of the drawing. */
const DETAIL = 2;
const WIDTH = VIEW.width * DETAIL;
const HEIGHT = VIEW.height * DETAIL;
/** Half of FIELD_OF_VIEW in src/scene/camera-rig.ts. */
const SLOPE = Math.tan((10 * Math.PI) / 180);
/** The shader's light and tone limits (src/scene/surface-material.ts). */
const LIGHT = normalize([-0.42, 0.62, 0.72]);
const MID = 0.52;
const DARK = 0.16;
/** The caps' inner circle is a region of its own. */
const INNER = 128;

interface Camera {
  eye: V3;
  right: V3;
  up: V3;
  back: V3;
}

const cameraOf = ({ camera: { home } }: SceneModel): Camera => {
  const polar = (home.polar * Math.PI) / 180;
  const azimuth = (home.azimuth * Math.PI) / 180;
  const back: V3 = [
    Math.sin(azimuth) * Math.sin(polar),
    Math.cos(polar),
    Math.cos(azimuth) * Math.sin(polar),
  ];
  const distance = Math.max(
    home.frame.height / SLOPE,
    (home.frame.width * VIEW.height) / (SLOPE * VIEW.width)
  );
  const right = normalize(cross([0, 1, 0], back));
  const [x, y, z] = scale(back, distance);
  const [tx, ty, tz] = home.target;
  return { back, eye: [tx + x, ty + y, tz + z], right, up: cross(back, right) };
};

interface Corner {
  x: number;
  y: number;
  /** 1 / distance: linear on screen, unlike the distance itself. */
  w: number;
}

type Paint = (
  pixel: number,
  weights: V3,
  corners: [number, number, number]
) => void;

/** Calls `paint` for every pixel of the surface nearer than what is there. */
const rasterize = (
  surface: Surface,
  camera: Camera,
  depth: Float32Array,
  bias: number,
  paint: Paint
) => {
  const points: Corner[] = [];
  for (let i = 0; i < surface.positions.length; i += 3) {
    const [x, y, z] = surface.positions.slice(i, i + 3);
    const from = sub([x, y, z], camera.eye);
    const w = -1 / dot(from, camera.back);
    const focal = (HEIGHT / 2 / SLOPE) * w;
    points.push({
      w,
      x: WIDTH / 2 + dot(from, camera.right) * focal,
      y: HEIGHT / 2 - dot(from, camera.up) * focal,
    });
  }
  for (let t = 0; t < surface.indices.length; t += 3) {
    const corners: [number, number, number] = [
      surface.indices[t],
      surface.indices[t + 1],
      surface.indices[t + 2],
    ];
    const [a, b, c] = corners.map((i) => points[i]);
    const area = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (Math.abs(area) < 1e-9) {
      continue;
    }
    const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x) - 0.5));
    const right = Math.min(WIDTH - 1, Math.max(a.x, b.x, c.x) - 0.5);
    const top = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y) - 0.5));
    const bottom = Math.min(HEIGHT - 1, Math.max(a.y, b.y, c.y) - 0.5);
    for (let y = top; y <= bottom; y += 1) {
      for (let x = left; x <= right; x += 1) {
        const px = x + 0.5;
        const py = y + 0.5;
        const u = ((b.x - px) * (c.y - py) - (b.y - py) * (c.x - px)) / area;
        const v = ((c.x - px) * (a.y - py) - (c.y - py) * (a.x - px)) / area;
        const s = 1 - u - v;
        if (u < 0 || v < 0 || s < 0) {
          continue;
        }
        const w = u * a.w + v * b.w + s * c.w;
        const pixel = y * WIDTH + x;
        if (w * (1 + bias) > depth[pixel]) {
          depth[pixel] = Math.max(depth[pixel], w);
          paint(pixel, [(u * a.w) / w, (v * b.w) / w, (s * c.w) / w], corners);
        }
      }
    }
  }
};

type Point = [number, number];

/** Distance from `p` to the segment between `a` and `b`. */
const awayFrom = (p: Point, a: Point, b: Point) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  const along = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (length2 || 1);
  const t = Math.min(1, Math.max(0, along));
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
};

/** Douglas-Peucker: drops the points a straight line already explains. */
const simplify = (points: Point[], slack: number): Point[] => {
  const keep = new Set([0, points.length - 1]);
  const pending: [number, number][] = [[0, points.length - 1]];
  for (let next = pending.pop(); next; next = pending.pop()) {
    const [from, to] = next;
    let worst = slack;
    let at = -1;
    for (let i = from + 1; i < to; i += 1) {
      const away = awayFrom(points[i], points[from], points[to]);
      if (away > worst) {
        worst = away;
        at = i;
      }
    }
    if (at > 0) {
      keep.add(at);
      pending.push([from, at], [at, to]);
    }
  }
  return points.filter((_, i) => keep.has(i));
};

const areaOf = (loop: Point[]) => {
  let sum = 0;
  for (const [i, [x, y]] of loop.entries()) {
    const [nx, ny] = loop[(i + 1) % loop.length];
    sum += x * ny - nx * y;
  }
  return Math.abs(sum / 2);
};

/** The borders of a mask, walked along the pixel edges. */
const outline = (inside: (x: number, y: number) => boolean) => {
  const stride = WIDTH + 1;
  const leaving = new Map<number, number[]>();
  const link = (from: number, to: number) => {
    const known = leaving.get(from);
    if (known) {
      known.push(to);
    } else {
      leaving.set(from, [to]);
    }
  };
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      if (!inside(x, y)) {
        continue;
      }
      const corner = y * stride + x;
      if (!inside(x, y - 1)) {
        link(corner, corner + 1);
      }
      if (!inside(x + 1, y)) {
        link(corner + 1, corner + 1 + stride);
      }
      if (!inside(x, y + 1)) {
        link(corner + 1 + stride, corner + stride);
      }
      if (!inside(x - 1, y)) {
        link(corner + stride, corner);
      }
    }
  }
  const loops: Point[][] = [];
  for (const start of leaving.keys()) {
    const loop: Point[] = [];
    let at: number | undefined = start;
    while (at !== undefined) {
      loop.push([at % stride, Math.floor(at / stride)]);
      at = leaving.get(at)?.pop();
    }
    if (loop.length > 4) {
      loops.push(loop);
    }
  }
  return loops;
};

/** Halves of the drawing's unit are enough, and short to write. */
const toPath = (loops: Point[][], slack: number, smallest: number) => {
  let path = "";
  for (const loop of loops) {
    if (areaOf(loop) < smallest * DETAIL * DETAIL) {
      continue;
    }
    const [first, ...others] = simplify(loop, slack * DETAIL);
    let [x, y] = first;
    path += `M${x} ${y}l`;
    path += others
      .slice(0, -1)
      .map(([nx, ny]) => {
        const step = `${nx - x} ${ny - y}`;
        [x, y] = [nx, ny];
        return step;
      })
      .join(" ");
    path += "z";
  }
  return path.replaceAll(" -", "-");
};

/** One axis of a vertex attribute, interpolated inside a triangle. */
const at = (list: number[], [i, j, k]: V3, [u, v, s]: V3, axis: number) =>
  list[i * 3 + axis] * u + list[j * 3 + axis] * v + list[k * 3 + axis] * s;

export const drawStill = async (
  pieces: Piece[],
  spec: SceneModel,
  atlas: Buffer
) => {
  const camera = cameraOf(spec);
  const depth = new Float32Array(WIDTH * HEIGHT);
  const labels = new Uint8Array(WIDTH * HEIGHT);
  const tones = new Uint8Array(WIDTH * HEIGHT);
  const marks = new Uint8Array(WIDTH * HEIGHT);
  const { data, info } = await sharp(atlas)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (const [index, { name, pivot, surface }] of pieces.entries()) {
    const { kind } = spec.nodes[name];
    rasterize(surface, camera, depth, 0, (pixel, weights, corners) => {
      const n = normalize([
        at(surface.normals, corners, weights, 0),
        at(surface.normals, corners, weights, 1),
        at(surface.normals, corners, weights, 2),
      ]);
      const facing = dot(n, camera.back) < 0 ? -1 : 1;
      const light =
        facing *
        (dot(n, camera.right) * LIGHT[0] +
          dot(n, camera.up) * LIGHT[1] +
          dot(n, camera.back) * LIGHT[2]);
      let tone = light < MID ? 1 : 0;
      if (light < DARK || facing < 0) {
        tone = 2;
      }
      let label = index + 1;
      if (kind === KIND.stick) {
        const x = at(surface.positions, corners, weights, 0) - pivot[0];
        const y = at(surface.positions, corners, weights, 1) - pivot[1];
        const z = at(surface.positions, corners, weights, 2) - pivot[2];
        if (y > spec.stick.height && Math.hypot(x, z) < spec.stick.cap) {
          label += INNER;
        }
      }
      labels[pixel] = label;
      tones[pixel] = tone;
      marks[pixel] = 0;
    });
  }
  for (const { marks: printed } of pieces) {
    const uvs = printed?.uvs;
    if (!printed || !uvs) {
      continue;
    }
    rasterize(printed, camera, depth, 0.0004, (pixel, [u, v, s], [i, j, k]) => {
      const x = uvs[i * 2] * u + uvs[j * 2] * v + uvs[k * 2] * s;
      const y = uvs[i * 2 + 1] * u + uvs[j * 2 + 1] * v + uvs[k * 2 + 1] * s;
      const column = Math.min(info.width - 1, Math.floor(x * info.width));
      const row = Math.min(info.height - 1, Math.floor(y * info.height));
      if (data[(row * info.width + column) * info.channels] > 115) {
        marks[pixel] = 1;
      }
    });
  }

  const read = (map: Uint8Array, x: number, y: number) =>
    x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT ? 0 : map[y * WIDTH + x];
  /** Shade stops short of the outlines, or it would wash them out. */
  const clear = (x: number, y: number) => {
    const label = read(labels, x, y);
    return (
      read(labels, x - 2, y) === label &&
      read(labels, x + 2, y) === label &&
      read(labels, x, y - 2) === label &&
      read(labels, x, y + 2) === label
    );
  };
  const paths: string[] = [];
  const add = (d: string, paint: string) => {
    if (d) {
      paths.push(`<path ${paint} d="${d}"/>`);
    }
  };

  const present = new Set(labels);
  for (let label = 1; label < 2 * INNER; label += 1) {
    if (!present.has(label)) {
      continue;
    }
    const { kind } = spec.nodes[pieces[(label % INNER) - 1].name];
    const loops = outline((x, y) => read(labels, x, y) === label);
    add(
      toPath(loops, 0.45, 12),
      `fill="var(--still-${kind === KIND.shell ? "body" : "part"})"`
    );
  }
  for (const [tone, opacity] of [
    [1, 0.45],
    [2, 0.4],
  ]) {
    const loops = outline(
      (x, y) =>
        read(tones, x, y) >= tone && read(labels, x, y) > 0 && clear(x, y)
    );
    add(
      toPath(loops, 0.6, 30),
      `fill="var(--still-shade)" stroke="none" opacity="${opacity}"`
    );
  }
  add(
    toPath(
      outline((x, y) => read(marks, x, y) === 1),
      0.3,
      2
    ),
    'fill="var(--still-ink)" stroke="none"'
  );
  add(
    toPath(
      outline((x, y) => read(labels, x, y) > 0),
      0.45,
      12
    ),
    'fill="none" stroke-width="2.6"'
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW.width} ${VIEW.height}"><g id="still" transform="scale(${1 / DETAIL})" stroke="var(--still-ink)" stroke-width="var(--still-stroke,1.8)" stroke-linejoin="round" fill-rule="evenodd">${paths.join("")}</g></svg>\n`;
};
