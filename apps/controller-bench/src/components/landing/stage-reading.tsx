import type {
  ControllerFrame,
  ControllerModel,
  StickId,
} from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { useEffect, useRef } from "react";

import { formatPercent } from "@/diagnosis/format";
import { formatAxis } from "@/lib/format";
import { PARTS, buttonName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import type { PartId } from "@/scene/contract";

/** Smaller movements are noise, not somebody using the input. */
const MOVED = 0.02;

const stickOf = (part: PartId): StickId | null => {
  if (part === "stick-left") {
    return "left";
  }
  return part === "stick-right" ? "right" : null;
};

/** One input and what it reads now: "R2 14%", "Left +0.15 −0.10", "Cross ×2". */
const describe = (
  id: PartId,
  frame: ControllerFrame,
  model: ControllerModel
): string | null => {
  const stick = stickOf(id);
  if (stick) {
    const { x, y } = frame.sticks[stick];
    const name =
      stick === "left" ? m.bench_left_short() : m.bench_right_short();
    return `${name} ${formatAxis(x)} ${formatAxis(y)}`;
  }
  if (id === "l2" || id === "r2") {
    return `${buttonName(id, model)} ${formatPercent(frame.triggers[id])}`;
  }
  const part = PARTS.find((candidate) => candidate.id === id);
  return part
    ? `${buttonName(part.button, model)} ×${frame.presses[part.button]}`
    : null;
};

const usedPart = (
  frame: ControllerFrame,
  before: ControllerFrame
): PartId | null => {
  const pressed = PARTS.find(
    ({ button }) => frame.presses[button] > before.presses[button]
  );
  if (pressed) {
    return pressed.id;
  }
  for (const stick of ["left", "right"] as const) {
    const [a, b] = [frame.sticks[stick], before.sticks[stick]];
    if (Math.hypot(a.x - b.x, a.y - b.y) > MOVED) {
      return `stick-${stick}`;
    }
  }
  return null;
};

/** The input under suspicion, or else the last one used. */
export const StageReading = ({ watch }: { watch: PartId | null }) => {
  const text = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let part = watch;
    return useControllerStore.subscribe(({ connection, frame }, previous) => {
      if (connection !== previous.connection) {
        // Another controller: what the last one did says nothing about it.
        part = watch;
        if (text.current && !watch) {
          text.current.textContent = m.landing_stage_idle();
        }
      }
      const before = previous.frame;
      // The first frame of a source counts presses from before this page.
      if (
        frame === before ||
        before.t === 0 ||
        connection.status !== "connected"
      ) {
        return;
      }
      part = watch ?? usedPart(frame, before) ?? part;
      const reading = part && describe(part, frame, connection.info.model);
      if (reading && text.current && text.current.textContent !== reading) {
        text.current.textContent = reading;
      }
    });
  }, [watch]);
  return (
    <p
      ref={text}
      className="min-w-0 truncate type-reading text-sm"
      suppressHydrationWarning
    >
      {m.landing_stage_idle()}
    </p>
  );
};
