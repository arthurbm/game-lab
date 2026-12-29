import type { ButtonId, ControllerModel } from "@lab/controller/contract";
import {
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  CircleIcon,
  SquareIcon,
  TriangleIcon,
  XIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

type Glyphs = Partial<Record<ButtonId, LucideIcon>>;

const DPAD: Glyphs = {
  dpadDown: ArrowDownIcon,
  dpadLeft: ArrowLeftIcon,
  dpadRight: ArrowRightIcon,
  dpadUp: ArrowUpIcon,
};

const PLAYSTATION: Glyphs = {
  ...DPAD,
  circle: CircleIcon,
  cross: XIcon,
  square: SquareIcon,
  triangle: TriangleIcon,
};

const printsShapes = (model: ControllerModel) =>
  model === "dualshock4" || model === "dualsense";

/** Whether the button carries a shape instead of a letter on this model. */
export const hasGlyph = (button: ButtonId, model: ControllerModel) =>
  button in (printsShapes(model) ? PLAYSTATION : DPAD);

/** The shape printed on the button, for those who go by the shape. */
export const ButtonGlyph = ({
  button,
  model,
  className,
}: {
  button: ButtonId;
  model: ControllerModel;
  className?: string;
}) => {
  const Glyph = printsShapes(model) ? PLAYSTATION[button] : DPAD[button];
  return Glyph ? <Glyph aria-hidden className={className} /> : null;
};
