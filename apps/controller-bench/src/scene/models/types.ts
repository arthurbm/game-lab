import type { ButtonId, ControllerModel } from "@lab/controller/contract";

import type { PartId } from "../contract";

export type Triple = [number, number, number];

/** Models with a 3D drawing. "unknown" never has one. */
export type DrawnModel = Exclude<ControllerModel, "unknown">;

/** How ink spreads over the part. The numbers mirror the shader's. */
export const KIND = {
  light: 4,
  plain: 0,
  shell: 1,
  stick: 2,
  touchpad: 3,
  trigger: 5,
} as const;

export interface NodeSpec {
  kind: number;
  /** The mesh's main part and, when there is one, its inner region's part. */
  part?: PartId;
  inner?: PartId;
  /** Offset in the exploded view. */
  explode: Triple;
  /** How far the part moves when the button is fully down. */
  press?: Triple;
  /** Where its assembly lines start. By default, one from the pivot. */
  lines?: Triple[];
}

/** Camera pose in spherical coordinates around a point of the model. */
export interface PoseSpec {
  target: Triple;
  /** Degrees around the vertical axis. 0 is the front; ±180, the triggers. */
  azimuth: number;
  /** Degrees from the vertical. 0 is from above. */
  polar: number;
  /** Half width and half height that must fit in the frame. */
  frame: { width: number; height: number };
}

/** Everything the scene needs to know about one controller besides its mesh. */
export interface SceneModel {
  id: DrawnModel;
  /** The product's name, the same in every language. */
  name: string;
  /** One entry per GLB node (see scripts/build-model.ts). */
  nodes: Record<string, NodeSpec>;
  /** Full movement, in radians. */
  travel: { trigger: number; stick: number };
  /** Where the thumb sits: rim height and the two circles drawn on the cap. */
  stick: { height: number; cap: number; groove: number };
  /** The touchpad's flat area, in model space. */
  pad?: { halfWidth: number; top: number; bottom: number };
  /** A light seen from the front, for when the main one faces away. */
  frontLight?: { node: string; at: Triple; visibleLike: PartId };
  camera: {
    home: PoseSpec;
    exploded: PoseSpec;
    parts: Partial<Record<PartId, PoseSpec>>;
  };
}

export const button = (
  part: ButtonId,
  explode: Triple,
  press: Triple
): NodeSpec => ({ explode, kind: KIND.plain, part, press });

export const stick = (side: "left" | "right", height: number): NodeSpec => ({
  explode: [0, height, 0],
  inner: side === "left" ? "l3" : "r3",
  kind: KIND.stick,
  part: `stick-${side}`,
  press: [0, -0.024, 0],
});

export const pose = (
  target: Triple,
  azimuth: number,
  polar: number,
  size: number
): PoseSpec => ({
  azimuth,
  frame: { height: size * 0.72, width: size },
  polar,
  target,
});

/** The same pose for every part of a cluster. */
export const cluster = (parts: PartId[], shared: PoseSpec) =>
  Object.fromEntries(parts.map((part) => [part, shared])) as Partial<
    Record<PartId, PoseSpec>
  >;
