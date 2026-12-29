import { add, cross, dot, normalize, scale, shade, sub } from "./geometry";
import type { Mesh, Tri, V3 } from "./geometry";

/** Below this, the two sides of an edge are one smooth surface. */
const SAME_SURFACE = 0.996;
/** A bulge larger than this share of the edge would be a guess, not a curve. */
const MAX_BULGE = 0.12;

interface Side {
  a: V3;
  b: V3;
}

/** The direction the curve leaves `normal`'s point in, along `d`. */
const tangent = (d: V3, one: V3, other: V3): V3 => {
  if (dot(one, other) > SAME_SURFACE) {
    const n = normalize(add(one, other));
    return sub(d, scale(n, dot(d, n)));
  }
  // On a fold the curve runs along the fold itself.
  const along = normalize(cross(one, other));
  return scale(along, dot(d, along));
};

const middle = (a: V3, b: V3, sides: Side[]): V3 => {
  const d = sub(b, a);
  const [one] = sides;
  const other = sides[1] ?? one;
  const bulge = scale(
    sub(tangent(d, one.a, other.a), tangent(d, one.b, other.b)),
    1 / 8
  );
  const size = Math.hypot(...bulge);
  const limit = MAX_BULGE * Math.hypot(...d);
  const kept = size > limit ? scale(bulge, limit / size) : bulge;
  return add(scale(add(a, b), 0.5), kept);
};

const keyOf = (i: number, j: number) => `${Math.min(i, j)}:${Math.max(i, j)}`;

/**
 * Splits every triangle in four. The new points sit on the curve that the
 * normals at both ends suggest, so a coarse outline turns round while the
 * original points and the sharp folds stay where they were.
 */
export const subdivide = (mesh: Mesh, crease: number): Mesh => {
  const { positions, triangles } = mesh;
  const { indices, normals } = shade(mesh, crease);
  const normalAt = (corner: number): V3 => {
    const i = indices[corner] * 3;
    return [normals[i], normals[i + 1], normals[i + 2]];
  };
  const edges = new Map<string, { a: number; b: number; sides: Side[] }>();
  for (const [face, tri] of triangles.entries()) {
    for (let k = 0; k < 3; k += 1) {
      const next = (k + 1) % 3;
      const flip = tri[k] > tri[next];
      const from = normalAt(face * 3 + k);
      const to = normalAt(face * 3 + next);
      const side = flip ? { a: to, b: from } : { a: from, b: to };
      const key = keyOf(tri[k], tri[next]);
      const edge = edges.get(key);
      if (edge) {
        edge.sides.push(side);
      } else {
        const [a, b] = flip ? [tri[next], tri[k]] : [tri[k], tri[next]];
        edges.set(key, { a, b, sides: [side] });
      }
    }
  }
  const points = [...positions];
  const middles = new Map<string, number>();
  for (const [key, { a, b, sides }] of edges) {
    middles.set(
      key,
      points.push(middle(positions[a], positions[b], sides)) - 1
    );
  }
  const middleOf = (i: number, j: number) => {
    const index = middles.get(keyOf(i, j));
    if (index === undefined) {
      throw new Error("Edge without a middle");
    }
    return index;
  };
  const split = triangles.flatMap(([a, b, c]): Tri[] => {
    const ab = middleOf(a, b);
    const bc = middleOf(b, c);
    const ca = middleOf(c, a);
    return [
      [a, ab, ca],
      [ab, b, bc],
      [ca, bc, c],
      [ab, bc, ca],
    ];
  });
  return { positions: points, triangles: split };
};
