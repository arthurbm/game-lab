import type { StickId, Vec2 } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { cn } from "cn";
import { useEffect, useRef } from "react";

import { formatPercent } from "@/diagnosis/format";
import { STICK_CENTER_MAX } from "@/diagnosis/thresholds";

const R = 100;
/** Magnification once the stick is at rest: a small error has to be visible. */
const ZOOM = 2.6;
const TICKS = Array.from({ length: 36 }, (_, i) => i * 10);

/** The distance from the center, drawn like a dimension on a blueprint. */
const Dimension = ({ rest, scale }: { rest: Vec2; scale: number }) => {
  const [x, y] = [rest.x * R * scale, rest.y * R * scale];
  const length = Math.hypot(x, y);
  if (length < 2) {
    return null;
  }
  const angle = (Math.atan2(y, x) * 180) / Math.PI;
  const upsideDown = Math.abs(angle) > 90;
  return (
    <g transform={`rotate(${angle})`} className="text-fault">
      <path
        d={`M0 0V-22M${length} 0V-22M0 -16H${length}`}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
      />
      <path d={`M0 -16l6 -3v6zM${length} -16l-6 -3v6z`} fill="currentColor" />
      <text
        x={length / 2}
        y={-24}
        textAnchor="middle"
        transform={upsideDown ? `rotate(180 ${length / 2} -28)` : undefined}
        className="fill-current type-reading text-[15px] font-bold"
      >
        {formatPercent(Math.hypot(rest.x, rest.y))}
      </text>
    </g>
  );
};

/**
 * A stick from above. It follows the controller store, and `onMove` lets visitors
 * drag it: only the cap captures the finger, so the page still scrolls.
 */
export const RestPlate = ({
  stick,
  zoomed,
  rest,
  onMove,
  children,
  className,
}: {
  stick: StickId;
  zoomed: boolean;
  rest: Vec2 | null;
  /** null when released. Absent when a real controller is in charge. */
  onMove?: (position: Vec2 | null) => void;
  /** Drawn under the stick, 100 units from the center to the edge. */
  children?: React.ReactNode;
  className?: string;
}) => {
  const svg = useRef<SVGSVGElement>(null);
  const cap = useRef<SVGGElement>(null);
  const scale = zoomed ? ZOOM : 1;

  useEffect(() => {
    const place = ({ x, y }: Vec2) =>
      cap.current?.setAttribute(
        "transform",
        `translate(${(x * R * scale).toFixed(1)} ${(y * R * scale).toFixed(1)})`
      );
    place(useControllerStore.getState().frame.sticks[stick]);
    return useControllerStore.subscribe(({ frame }) =>
      place(frame.sticks[stick])
    );
  }, [scale, stick]);

  const drag = (event: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!(box && onMove)) {
      return;
    }
    // The drawing is 240 units wide and always drags at its natural size.
    const unit = (box.width / 240) * R;
    const x = (event.clientX - box.left - box.width / 2) / unit;
    const y = (event.clientY - box.top - box.height / 2) / unit;
    onMove({ x, y });
  };
  const release = () => onMove?.(null);

  return (
    <svg
      ref={svg}
      viewBox="-120 -120 240 240"
      aria-hidden
      className={cn("select-none", className)}
    >
      <circle r={R} className="fill-card stroke-rule" strokeWidth={2} />
      {TICKS.map((angle) => (
        <line
          key={angle}
          x1={R}
          x2={angle % 90 === 0 ? R + 14 : R + 7}
          transform={`rotate(${angle})`}
          className="stroke-rule"
          strokeWidth={angle % 90 === 0 ? 2 : 1}
        />
      ))}
      <path
        d={`M${-R} 0H${R}M0 ${-R}V${R}`}
        className="stroke-rule/40"
        strokeWidth={1}
      />
      <circle
        r={STICK_CENTER_MAX * R}
        fill="none"
        vectorEffect="non-scaling-stroke"
        strokeDasharray="5 4"
        strokeWidth={1.5}
        className="stroke-rule motion-safe:transition-transform motion-safe:duration-500"
        style={{ transform: `scale(${scale})` }}
      />
      {children}
      <g ref={cap}>
        <circle
          r={zoomed ? 16 : 30}
          data-stick-cap
          onPointerDown={(event) => {
            if (onMove) {
              event.currentTarget.setPointerCapture(event.pointerId);
              drag(event);
            }
          }}
          onPointerMove={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              drag(event);
            }
          }}
          onPointerUp={release}
          onPointerCancel={release}
          className={cn(
            "stroke-rule",
            zoomed ? "fill-signal/25" : "fill-signal/60",
            onMove && "cursor-grab touch-none active:cursor-grabbing"
          )}
          strokeWidth={2}
        />
        <circle
          r={5}
          className="pointer-events-none fill-signal stroke-rule"
          strokeWidth={2}
        />
      </g>
      {rest ? <Dimension rest={rest} scale={scale} /> : null}
    </svg>
  );
};
