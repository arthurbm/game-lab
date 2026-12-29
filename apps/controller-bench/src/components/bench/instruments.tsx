import type { StickId, ControllerModel } from "@lab/controller/contract";
import { DialGauge } from "@lab/ui/components/manual/dial-gauge";
import type { DialGaugeHandle } from "@lab/ui/components/manual/dial-gauge";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { StickPlot } from "@lab/ui/components/manual/stick-plot";
import type { StickPlotHandle } from "@lab/ui/components/manual/stick-plot";
import { cn } from "cn";
import { useRef } from "react";

import { useControllerFrame } from "@/hooks/use-controller-frame";
import { decimalMark } from "@/lib/format";
import { buttonName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

export const Instrument = ({
  figure,
  title,
  children,
  className,
}: {
  figure: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section
    className={cn(
      "flex min-w-0 flex-col justify-between gap-3 bg-background p-3",
      className
    )}
  >
    <h2>
      <FigureCaption figure={figure}>{title}</FigureCaption>
    </h2>
    {children}
  </section>
);

const BOTH_STICKS: StickId[] = ["left", "right"];

/** Give these two a new `key` to clear what they have accumulated. */
export const SticksInstrument = ({
  sticks: readable = BOTH_STICKS,
}: {
  /** The sticks this source can read. */
  sticks?: StickId[];
}) => {
  const left = useRef<StickPlotHandle>(null);
  const right = useRef<StickPlotHandle>(null);
  useControllerFrame(({ sticks }) => {
    left.current?.push(sticks.left.x, sticks.left.y);
    right.current?.push(sticks.right.x, sticks.right.y);
  });
  return (
    <div className="grid grid-cols-2 gap-3">
      {readable.includes("left") ? (
        <StickPlot
          ref={left}
          label={m.bench_left_short()}
          decimalMark={decimalMark()}
        />
      ) : null}
      {readable.includes("right") ? (
        <StickPlot
          ref={right}
          label={m.bench_right_short()}
          decimalMark={decimalMark()}
        />
      ) : null}
    </div>
  );
};

export const TriggersInstrument = ({ model }: { model: ControllerModel }) => {
  const l2 = useRef<DialGaugeHandle>(null);
  const r2 = useRef<DialGaugeHandle>(null);
  useControllerFrame(({ triggers }) => {
    l2.current?.set(triggers.l2);
    r2.current?.set(triggers.r2);
  });
  return (
    <div className="grid grid-cols-2 gap-3">
      <DialGauge ref={l2} label={buttonName("l2", model)} />
      <DialGauge ref={r2} label={buttonName("r2", model)} />
    </div>
  );
};

/** Fingers on the touchpad, in the part's proportions. */
export const TouchpadPlot = ({ className }: { className?: string }) => {
  const fingers = useRef<(SVGGElement | null)[]>([]);
  const readout = useRef<HTMLParagraphElement>(null);
  useControllerFrame(({ touches }) => {
    for (const [i, finger] of fingers.current.entries()) {
      const touch = touches.at(i);
      finger?.setAttribute("visibility", touch ? "visible" : "hidden");
      if (touch) {
        finger?.setAttribute(
          "transform",
          `translate(${(touch.x * 192).toFixed(1)} ${(touch.y * 94).toFixed(1)})`
        );
      }
    }
    if (readout.current) {
      readout.current.textContent =
        touches.length === 0
          ? m.bench_no_finger()
          : touches.map(({ x, y }) => `X${whole(x)} Y${whole(y)}`).join("  ");
    }
  });
  return (
    <div className={cn("flex flex-col items-center gap-2", className)}>
      <svg viewBox="-10 -10 212 114" className="w-full max-w-64" aria-hidden>
        <rect
          width={192}
          height={94}
          rx={5}
          className="fill-card stroke-rule"
          strokeWidth={1.5}
        />
        {Array.from({ length: 7 }, (_, i) => (
          <line
            key={i}
            x1={(i + 1) * 24}
            x2={(i + 1) * 24}
            y1={0}
            y2={94}
            className="stroke-rule/30"
            strokeWidth={0.75}
          />
        ))}
        {Array.from({ length: 3 }, (_, i) => (
          <line
            key={i}
            y1={(i + 1) * 23.5}
            y2={(i + 1) * 23.5}
            x1={0}
            x2={192}
            className="stroke-rule/30"
            strokeWidth={0.75}
          />
        ))}
        {[0, 1].map((i) => (
          <g
            key={i}
            ref={(el) => {
              fingers.current[i] = el;
            }}
            visibility="hidden"
          >
            <circle
              r={8}
              className="fill-signal stroke-rule"
              strokeWidth={1.5}
            />
            <text
              y={3}
              textAnchor="middle"
              className="fill-signal-foreground text-[9px] font-bold"
            >
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <p ref={readout} className="type-reading text-sm">
        {m.bench_no_finger()}
      </p>
    </div>
  );
};

const whole = (value: number) => Math.round(value * 100);

const AXES = ["x", "y", "z"] as const;

/** An artificial horizon from gravity, and rotation on the three axes. */
export const MotionInstrument = () => {
  const horizon = useRef<SVGGElement>(null);
  const bars = useRef<Record<string, SVGRectElement | null>>({});
  const values = useRef<Record<string, HTMLElement | null>>({});
  useControllerFrame(({ motion: { accel, gyro } }) => {
    const roll = (Math.atan2(accel.x, accel.y) * 180) / Math.PI;
    const pitch = Math.atan2(accel.z, Math.hypot(accel.x, accel.y));
    horizon.current?.setAttribute(
      "transform",
      `rotate(${roll.toFixed(1)}) translate(0 ${(pitch * 32).toFixed(1)})`
    );
    for (const axis of AXES) {
      const rate = gyro[axis];
      const width = Math.min(30, Math.abs(rate) / 12);
      bars.current[axis]?.setAttribute("width", width.toFixed(1));
      bars.current[axis]?.setAttribute(
        "x",
        (rate < 0 ? 30 - width : 30).toFixed(1)
      );
      const value = values.current[axis];
      if (value) {
        value.textContent = `${Math.round(rate)}`;
      }
    }
  });
  return (
    <div className="flex items-center justify-center gap-3">
      <svg viewBox="-52 -52 104 104" className="w-24 shrink-0" aria-hidden>
        <clipPath id="horizon-clip">
          <circle r={46} />
        </clipPath>
        <circle r={46} className="fill-card" />
        <g clipPath="url(#horizon-clip)">
          <g ref={horizon}>
            <rect
              x={-90}
              y={0}
              width={180}
              height={140}
              className="fill-rule/20"
            />
            <line x1={-90} x2={90} className="stroke-rule" strokeWidth={1.5} />
            {[-24, -12, 12, 24].map((y) => (
              <line
                key={y}
                x1={-9}
                x2={9}
                y1={y}
                y2={y}
                className="stroke-rule"
                strokeWidth={0.75}
              />
            ))}
          </g>
        </g>
        <circle r={46} fill="none" className="stroke-rule" strokeWidth={1.5} />
        <path
          d="M-26 0H-9L0 7L9 0H26"
          fill="none"
          className="stroke-signal"
          strokeWidth={3}
        />
      </svg>
      <dl className="grid grid-cols-[auto_auto_5ch] items-center gap-x-2 gap-y-1 text-sm">
        {AXES.map((axis) => (
          <div
            key={axis}
            className="col-span-3 grid grid-cols-subgrid items-center"
          >
            <dt className="type-reading uppercase">{axis}</dt>
            <dd className="contents">
              <svg viewBox="0 0 60 8" className="w-12" aria-hidden>
                <rect
                  width={60}
                  height={8}
                  className="fill-card stroke-rule/60"
                  strokeWidth={1}
                />
                <rect
                  ref={(el) => {
                    bars.current[axis] = el;
                  }}
                  x={30}
                  height={8}
                  width={0}
                  className="fill-signal"
                />
                <line x1={30} x2={30} y1={0} y2={8} className="stroke-rule" />
              </svg>
              <span
                ref={(el) => {
                  values.current[axis] = el;
                }}
                className="text-right type-reading"
              >
                0
              </span>
            </dd>
          </div>
        ))}
        <p className="col-span-3 text-xs text-muted-foreground">
          {m.bench_rotation_unit()}
        </p>
      </dl>
    </div>
  );
};
