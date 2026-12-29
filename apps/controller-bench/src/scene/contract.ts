import type {
  ButtonId,
  ControllerModel,
  StickId,
  TriggerId,
  Vec2,
} from "@lab/controller/contract";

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

/**
 * Makes the drawing respond to mouse and touch. The scene only reports: the
 * caller writes to the controller store, and the drawing follows the store.
 */
export interface SceneGestures {
  /** A tap on a stick arrives as `l3` or `r3`. */
  onPartPress?: (part: ButtonId, down: boolean) => void;
  /** Same axes as a frame's sticks. null when the stick is released. */
  onStickMove?: (stick: StickId, position: Vec2 | null) => void;
  /** 0 to 1. Arrives along with the trigger's `onPartPress`. */
  onTriggerMove?: (trigger: TriggerId, value: number) => void;
}

export interface ControllerSceneProps extends SceneGestures {
  palette: ScenePalette;
  /**
   * Which controller to draw, from ControllerInfo.model. DualShock 4 by default.
   * Check `hasModel` first: without a model there is nothing to draw.
   */
  model?: ControllerModel;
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
  /** Brings the camera to one part, in any view. Wins over `target`. */
  focus?: PartId | null;
  /**
   * Parts under suspicion: outlined in the fault colour while the rest fades.
   * Raise `explode` along with it to open the drawing.
   */
  suspects?: PartId[];
  /** Called every frame. Do not call setState here: write to refs. */
  onAnchors?: (anchors: Anchors) => void;
  className?: string;
}
