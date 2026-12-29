import { cn } from "cn";
import { useImperativeHandle, useRef } from "react";
import type { Ref } from "react";

export interface TickRulerHandle {
  /** 0 a 1. Escreve direto no DOM, sem re-render. */
  set: (fraction: number) => void;
}

/** Barra graduada. Atualize por `ref` quando o valor muda a cada quadro. */
export const TickRuler = ({
  ref,
  initial = 0,
  className,
}: {
  ref?: Ref<TickRulerHandle>;
  initial?: number;
  className?: string;
}) => {
  const bar = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({
    set: (fraction) => {
      const clamped = Math.min(1, Math.max(0, fraction));
      if (bar.current) {
        bar.current.style.transform = `scaleX(${clamped})`;
      }
    },
  }));
  return (
    <div
      aria-hidden
      data-slot="tick-ruler"
      className={cn("relative h-6 border-2 border-rule bg-card", className)}
    >
      <div
        ref={bar}
        className="absolute inset-0 origin-left bg-signal"
        style={{ transform: `scaleX(${initial})` }}
      />
      <svg
        className="absolute inset-0 size-full text-rule"
        preserveAspectRatio="none"
        viewBox="0 0 100 10"
      >
        {Array.from({ length: 49 }, (_, i) => (
          <line
            key={i}
            x1={(i + 1) * 2}
            x2={(i + 1) * 2}
            y1={(i + 1) % 5 === 0 ? 4 : 7}
            y2={10}
            stroke="currentColor"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </div>
  );
};
