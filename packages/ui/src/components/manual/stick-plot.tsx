import { cn } from "cn";
import { useImperativeHandle, useRef } from "react";
import type { Ref } from "react";

export interface StickPlotHandle {
  /** Axes from -1 to 1. Writes straight to the DOM, without a re-render. */
  push: (x: number, y: number) => void;
  /** Clears the trail and the outline. */
  reset: () => void;
}

const R = 50;
const TRAIL = 48;
const SECTORS = 48;

/** The sign is always there, so the number does not jump around. */
export const formatAxis = (value: number, decimalMark = ".") => {
  const abs = Math.abs(value).toFixed(2);
  const sign = value < 0 && abs !== "0.00" ? "−" : "+";
  return sign + abs.replace(".", decimalMark);
};

/**
 * The stick's position on a graduated target. The trail shows the recent path
 * and the outline, how far the stick has reached in each direction.
 */
export const StickPlot = ({
  ref,
  label,
  decimalMark = ".",
  className,
}: {
  ref?: Ref<StickPlotHandle>;
  label: string;
  /** "," in languages that write 0,50. */
  decimalMark?: string;
  className?: string;
}) => {
  const dot = useRef<SVGGElement>(null);
  const older = useRef<SVGPolylineElement>(null);
  const recent = useRef<SVGPolylineElement>(null);
  const envelope = useRef<SVGPolygonElement>(null);
  const readX = useRef<HTMLSpanElement>(null);
  const readY = useRef<HTMLSpanElement>(null);
  const trail = useRef<string[]>([]);
  const reach = useRef(new Float32Array(SECTORS));

  useImperativeHandle(ref, () => ({
    push: (x, y) => {
      const px = (x * R).toFixed(1);
      const py = (y * R).toFixed(1);
      dot.current?.setAttribute("transform", `translate(${px} ${py})`);

      const points = trail.current;
      points.push(`${px},${py}`);
      if (points.length > TRAIL) {
        points.shift();
      }
      const half = Math.max(0, points.length - TRAIL / 3);
      older.current?.setAttribute("points", points.join(" "));
      recent.current?.setAttribute("points", points.slice(half).join(" "));

      const distance = Math.hypot(x, y);
      const turn = (Math.atan2(y, x) / (2 * Math.PI) + 1) % 1;
      const sector = Math.round(turn * SECTORS) % SECTORS;
      if (distance > reach.current[sector]) {
        reach.current[sector] = distance;
        const outline: string[] = [];
        for (const [i, r] of reach.current.entries()) {
          const a = (i / SECTORS) * 2 * Math.PI;
          outline.push(
            `${(Math.cos(a) * r * R).toFixed(1)},${(Math.sin(a) * r * R).toFixed(1)}`
          );
        }
        envelope.current?.setAttribute("points", outline.join(" "));
      }
      if (readX.current) {
        readX.current.textContent = formatAxis(x, decimalMark);
      }
      if (readY.current) {
        readY.current.textContent = formatAxis(y, decimalMark);
      }
    },
    reset: () => {
      trail.current = [];
      reach.current.fill(0);
      older.current?.setAttribute("points", "");
      recent.current?.setAttribute("points", "");
      envelope.current?.setAttribute("points", "");
    },
  }));

  return (
    <div
      data-slot="stick-plot"
      className={cn("flex min-w-0 flex-col items-center gap-1", className)}
    >
      <svg viewBox="-60 -60 120 120" className="w-full max-w-40" aria-hidden>
        <circle r={R} className="fill-card stroke-rule" strokeWidth={1.5} />
        <circle
          r={R / 2}
          fill="none"
          className="stroke-rule/50"
          strokeWidth={0.75}
          strokeDasharray="2 2"
        />
        <path
          d="M-58 0H58M0 -58V58"
          className="stroke-rule/50"
          strokeWidth={0.75}
        />
        {Array.from({ length: 24 }, (_, i) => (
          <line
            key={i}
            x1={R}
            x2={i % 6 === 0 ? R + 7 : R + 3.5}
            className="stroke-rule"
            strokeWidth={i % 6 === 0 ? 1.5 : 0.75}
            transform={`rotate(${i * 15})`}
          />
        ))}
        <polygon
          ref={envelope}
          className="fill-signal/20 stroke-signal"
          strokeWidth={0.75}
        />
        <polyline
          ref={older}
          fill="none"
          className="stroke-rule/45"
          strokeWidth={1}
        />
        <polyline
          ref={recent}
          fill="none"
          className="stroke-rule"
          strokeWidth={1.75}
        />
        <g ref={dot}>
          <circle r={5} className="fill-signal stroke-rule" strokeWidth={1.5} />
        </g>
      </svg>
      <div className="flex flex-wrap items-baseline justify-center gap-x-2 text-sm">
        <span className="font-semibold">{label}</span>
        <span className="type-reading whitespace-nowrap">
          X<span ref={readX}>{formatAxis(0, decimalMark)}</span> Y
          <span ref={readY}>{formatAxis(0, decimalMark)}</span>
        </span>
      </div>
    </div>
  );
};
