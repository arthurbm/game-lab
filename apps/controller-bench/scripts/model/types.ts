import type { Mesh, V3 } from "./geometry";
import type { Atlas, Decal } from "./print";

/** Where a callout line touches a part: point and outgoing direction. */
export interface AnchorSpec {
  from: V3;
  facing: V3;
}

/** One node of the GLB: the files it is made of and what is printed on it. */
export interface PartSpec {
  /** One OBJ file, or several that move together. */
  file: string | string[];
  /** Point the part turns around: the origin unless given. */
  pivot?: V3 | "middle";
  /** Where to put a mesh that comes centred on the origin. */
  offset?: V3;
  /** Folds sharper than this many degrees stay sharp. */
  crease?: number;
  /** How many times to split each triangle in four, rounding its curves. */
  smooth?: number;
  /** Last word on the mesh, already in place. */
  reshape?: (mesh: Mesh) => Mesh;
  anchors?: Record<string, AnchorSpec>;
  decals?: Decal[];
  light?: boolean;
}

/** Everything the script needs to build one controller. */
export interface ControllerBuild {
  copyright: string;
  atlas: Atlas;
  parts: Record<string, PartSpec>;
  /** Pieces that no file has, made from the ones that exist. */
  extras?: (
    meshOf: (part: string) => Mesh
  ) => Record<
    string,
    { mesh: Mesh; pivot: V3; crease: number; light?: boolean }
  >;
}
