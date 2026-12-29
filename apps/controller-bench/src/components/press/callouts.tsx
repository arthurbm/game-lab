import type { Vec2 } from "@lab/controller/contract";

import { isNoisy, isOffCenter } from "@/diagnosis/results";
import type { Direction } from "@/diagnosis/results";
import { TRIGGER_REST_MAX } from "@/diagnosis/thresholds";
import { stepKey } from "@/lib/parts";
import { shortestSide } from "@/press/findings";
import type { PrintFinding } from "@/press/findings";
import { clamp } from "@/press/geometry";
import { INK, PAPER } from "@/press/inks";
import { BRAIDS, ROSETTES, ROSETTE_RADIUS, WASH } from "@/press/layout";
import type { Plate } from "@/press/plate";
import { PLATE } from "@/press/type";

/** The number that ties an area to its line in the footer and in the legend. */
export const Badge = ({
  number,
  x,
  y,
  radius = 17,
}: {
  number: number;
  x: number;
  y: number;
  radius?: number;
}) => (
  <g>
    <circle
      cx={x}
      cy={y}
      r={radius}
      fill={INK}
      stroke={PAPER}
      strokeWidth={3}
    />
    <text
      x={x}
      y={y + radius * 0.36}
      fontSize={radius * 1.12}
      textAnchor="middle"
      fill={PAPER}
      style={{ ...PLATE, fontWeight: 800 }}
    >
      {number}
    </text>
  </g>
);

const AWAY: Record<Direction, Vec2> = {
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
};

type Placed = Record<"badge" | "target", Vec2>;

/** Where the number sits, and the exact spot on the drawing it points to. */
const place = (
  { step }: PrintFinding,
  { sticks, touchpad, triggers }: Plate
): Placed | null => {
  if (step.kind === "stick") {
    const center = ROSETTES[step.stick];
    const area = sticks[step.stick];
    const outward = step.stick === "left" ? -1 : 1;
    // On the ring, where the corner of the area leaves room for it.
    const badge = {
      x: center.x + outward * ROSETTE_RADIUS * 0.78,
      y: center.y - ROSETTE_RADIUS * 0.78,
    };
    const side = shortestSide(area.reach);
    if (area.state === "drawn" && !isOffCenter(area) && side) {
      const away = AWAY[side];
      const middle = ((clamp(area.reach[side]) + 1) / 2) * ROSETTE_RADIUS;
      return {
        badge,
        target: {
          x: center.x + away.x * middle,
          y: center.y + away.y * middle,
        },
      };
    }
    const shows = isOffCenter(area) || isNoisy(area);
    return {
      badge,
      target: shows
        ? {
            x: center.x + clamp(area.rest.x, -1) * ROSETTE_RADIUS,
            y: center.y + clamp(area.rest.y, -1) * ROSETTE_RADIUS,
          }
        : center,
    };
  }
  if (step.kind === "trigger") {
    const { max, rest, state } = triggers[step.trigger];
    const box = BRAIDS[step.trigger];
    const stuck = rest > TRIGGER_REST_MAX;
    const gap = stuck ? clamp(rest) / 2 : (clamp(max) + 1) / 2;
    const at = state === "drawn" ? gap : 0.5;
    const across = step.trigger === "r2" ? 1 - at : at;
    const x = box.x + across * box.width;
    return {
      badge: { x, y: box.y },
      target: { x, y: box.y + box.height / 2 },
    };
  }
  if (step.kind === "touchpad") {
    const x = WASH.x + ((clamp(touchpad.coverage) + 1) / 2) * WASH.width;
    return {
      badge: { x, y: WASH.y },
      target: { x, y: WASH.y + WASH.height / 2 },
    };
  }
  // Buttons carry their own bracket: see Perforation.
  return null;
};

/** Numbered pointers over the faults. Ink on a paper outline, never a color. */
export const Callouts = ({ plate }: { plate: Plate }) =>
  plate.findings.map((finding) => {
    const placed = place(finding, plate);
    if (!placed) {
      return null;
    }
    const { badge, target } = placed;
    const leader = `M${badge.x.toFixed(1)} ${badge.y.toFixed(1)}L${target.x.toFixed(1)} ${target.y.toFixed(1)}`;
    return (
      <g key={stepKey(finding.step)}>
        <path d={leader} stroke={PAPER} strokeWidth={9} />
        <path d={leader} stroke={INK} strokeWidth={3} />
        <circle
          cx={target.x}
          cy={target.y}
          r={7}
          fill={INK}
          stroke={PAPER}
          strokeWidth={3}
        />
        <Badge number={finding.number} {...badge} />
      </g>
    );
  });
