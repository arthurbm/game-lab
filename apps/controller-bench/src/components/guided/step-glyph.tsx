import type { ButtonId } from "@lab/controller/contract";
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

import type { Step } from "@/diagnosis/contract";

const GLYPHS: Partial<Record<ButtonId, LucideIcon>> = {
  cross: XIcon,
  circle: CircleIcon,
  square: SquareIcon,
  triangle: TriangleIcon,
  dpadUp: ArrowUpIcon,
  dpadDown: ArrowDownIcon,
  dpadLeft: ArrowLeftIcon,
  dpadRight: ArrowRightIcon,
};

/** Desenho gravado na peça, para quem reconhece pela forma. */
export const StepGlyph = ({
  step,
  className,
}: {
  step: Step;
  className?: string;
}) => {
  const Glyph = step.kind === "button" ? GLYPHS[step.button] : undefined;
  return Glyph ? <Glyph aria-hidden className={className} /> : null;
};
