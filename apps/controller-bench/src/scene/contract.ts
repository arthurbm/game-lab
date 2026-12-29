import type { ButtonId, StickId } from "@lab/controller/contract";

import type { Verdict } from "@/diagnosis/contract";

/** Parts the scene can highlight, colour and anchor. */
export type PartId =
  | ButtonId
  | `stick-${StickId}`
  | "touch-surface"
  | "lightbar";

/** Resolved colours (not CSS variables), because Three.js does not read CSS. */
export interface ScenePalette {
  paper: string;
  ink: string;
  body: string;
  bodyShade: string;
  part: string;
  active: string;
  target: string;
  verdicts: Record<Verdict, string>;
}

/** The part's position in pixels, from the scene's top left corner. */
export interface Anchor {
  x: number;
  y: number;
  /** false when the part faces away or is out of frame. */
  visible: boolean;
}

export type Anchors = Partial<Record<PartId, Anchor>>;

export interface ControllerSceneProps {
  palette: ScenePalette;
  /** Part the test is asking for now: it pulses in the `target` colour. */
  target?: PartId | null;
  /** Colours each part by its test result. */
  verdicts?: Partial<Record<PartId, Verdict>>;
  /**
   * "live": reacts to the controller, including its tilt.
   * "guided": the camera goes to the requested part, even L1/L2/R1/R2 at the back.
   * "static": at rest, for the report.
   */
  view: "live" | "guided" | "static";
  /** Turns the model along with the physical controller. Only in "live". */
  followMotion?: boolean;
  /** Exploded view: 0 is assembled, 1 has the parts pulled apart. */
  explode?: number;
  /** Called every frame. Do not call setState here: write to refs. */
  onAnchors?: (anchors: Anchors) => void;
  className?: string;
}
