import { cn } from "cn";
import { useImperativeHandle, useRef } from "react";
import type { Ref } from "react";

export interface DialGaugeHandle {
  /** 0 to 1. Writes straight to the DOM, without a re-render. */
  set: (value: number) => void;
  /** Clears the peak mark. */
  reset: () => void;
}

const SWEEP = 100;
const CX = 60;
const CY = 66;
const angleOf = (value: number) => -SWEEP / 2 + value * SWEEP;

const polar = (radius: number, value: number) => {
  const a = ((angleOf(value) - 90) * Math.PI) / 180;
  return {
    x: +(CX + radius * Math.cos(a)).toFixed(2),
    y: +(CY + radius * Math.sin(a)).toFixed(2),
  };
};

/** A needle gauge. The small mark holds the highest value seen. */
export const DialGauge = ({
  ref,
  label,
  className,
}: {
  ref?: Ref<DialGaugeHandle>;
  label: string;
  className?: string;
}) => {
  const needle = useRef<SVGGElement>(null);
  const peak = useRef<SVGGElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const max = useRef(0);

  useImperativeHandle(ref, () => {
    const place = (el: SVGGElement | null, value: number) =>
      el?.setAttribute("transform", `rotate(${angleOf(value)} ${CX} ${CY})`);
    return {
      set: (raw) => {
        const value = Math.min(1, Math.max(0, raw));
        place(needle.current, value);
        if (value > max.current) {
          max.current = value;
          place(peak.current, value);
        }
        if (readout.current) {
          readout.current.textContent = `${Math.round(value * 100)}%`;
        }
      },
      reset: () => {
        max.current = 0;
        place(peak.current, 0);
      },
    };
  });

  const from = polar(50, 0);
  const to = polar(50, 1);
  return (
    <div
      data-slot="dial-gauge"
      className={cn("flex min-w-0 flex-col items-center", className)}
    >
      <svg viewBox="6 4 108 69" className="w-full max-w-40" aria-hidden>
        <path
          d={`M${from.x} ${from.y}A50 50 0 0 1 ${to.x} ${to.y}`}
          fill="none"
          className="stroke-rule"
          strokeWidth={1.5}
        />
        {Array.from({ length: 21 }, (_, i) => {
          const major = i % 5 === 0;
          const a = polar(50, i / 20);
          const b = polar(major ? 42 : 46, i / 20);
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              className="stroke-rule"
              strokeWidth={major ? 1.5 : 0.75}
            />
          );
        })}
        <g ref={peak} transform={`rotate(${angleOf(0)} ${CX} ${CY})`}>
          <path
            d={`M${CX} ${CY - 50}l-3.5 -6h7z`}
            className="fill-signal stroke-rule"
            strokeWidth={0.75}
          />
        </g>
        <g ref={needle} transform={`rotate(${angleOf(0)} ${CX} ${CY})`}>
          <line
            x1={CX}
            y1={CY}
            x2={CX}
            y2={CY - 46}
            className="stroke-signal"
            strokeWidth={3}
          />
        </g>
        <circle cx={CX} cy={CY} r={5} className="fill-rule" />
      </svg>
      <p className="flex w-full items-baseline justify-center gap-2 text-sm">
        <span className="font-semibold">{label}</span>
        <span ref={readout} className="w-[4ch] text-right type-reading">
          0%
        </span>
      </p>
    </div>
  );
};
