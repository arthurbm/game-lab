import { cn } from "cn";

import { STRENGTHS } from "@/checks/vibration";
import type { MotorChoice } from "@/checks/vibration";
import { m } from "@/paraglide/messages.js";

/** A motor seen from its axle: the off-center weight is what makes it vibrate. */
const Motor = ({
  x,
  r,
  active,
  speed,
}: {
  x: number;
  r: number;
  active: boolean;
  speed: string;
}) => (
  <g transform={`translate(${x} 122)`}>
    <circle
      r={r}
      strokeWidth={2}
      className={cn("stroke-rule", active ? "fill-signal/30" : "fill-card")}
    />
    <g className={cn(active && `motion-safe:animate-spin ${speed}`)}>
      {/* A full circle keeps the turning group centered on the axle. */}
      <circle r={r - 5} fill="none" />
      <path
        d={`M${5 - r} 0A${r - 5} ${r - 5} 0 0 0 ${r - 5} 0z`}
        strokeWidth={2}
        className={cn("stroke-rule", active ? "fill-signal" : "fill-rule/20")}
      />
    </g>
    <circle r={3} className="fill-rule" />
    {active ? (
      <path
        d={`M${-r - 9} -14q-7 14 0 28M${-r - 17} -20q-10 20 0 40M${r + 9} -14q7 14 0 28M${r + 17} -20q10 20 0 40`}
        fill="none"
        strokeWidth={3}
        className="stroke-signal"
      />
    ) : null}
  </g>
);

/** No particular model: the heavy motor on the left, the light one on the right. */
export const MotorFigure = ({ running }: { running: MotorChoice | null }) => {
  const { strong, weak } = running
    ? STRENGTHS[running]
    : { strong: 0, weak: 0 };
  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-2">
      <svg viewBox="0 0 400 250" className="w-full" aria-hidden>
        <path
          d="M112 34C78 34 58 48 46 84L16 186C8 220 26 240 48 236C74 231 88 188 116 180H284C312 188 326 231 352 236C374 240 392 220 384 186L354 84C342 48 322 34 288 34Z"
          className="fill-card stroke-rule"
          strokeWidth={3}
          strokeLinejoin="round"
        />
        <rect
          x={156}
          y={44}
          width={88}
          height={42}
          rx={4}
          className="fill-none stroke-rule/50"
          strokeWidth={1.5}
        />
        <Motor
          x={104}
          r={36}
          active={strong > 0}
          speed="[animation-duration:420ms]"
        />
        <Motor
          x={296}
          r={24}
          active={weak > 0}
          speed="[animation-duration:240ms]"
        />
      </svg>
      <div className="grid grid-cols-2 text-center text-sm font-semibold">
        <p>
          <span className="bg-background px-1">
            {m.tools_vibration_strong()}
          </span>
        </p>
        <p>
          <span className="bg-background px-1">{m.tools_vibration_weak()}</span>
        </p>
      </div>
    </div>
  );
};
