import { useRef } from "react";

import { DROP_MS, stripColumns } from "@/checks/signal-check";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { formatMs } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import { useChecksStore } from "@/stores/checks";

const WIDTH = 480;
const HEIGHT = 200;
const COLUMNS = 240;
const STEP = WIDTH / COLUMNS;
/** Longer intervals end at the top, where a mark shows them. */
const TOP_MS = DROP_MS;
const LINES_MS = [50, 100, 150];
/** The shortest interval that `analyzeSignal` may count as a gap. */
const LONG_MS = 25;

const yOf = (ms: number) => HEIGHT - (Math.min(ms, TOP_MS) / TOP_MS) * HEIGHT;

const bars = (strip: readonly number[], shown: (ms: number) => boolean) =>
  strip
    .map((ms, index) =>
      ms > 0 && shown(ms)
        ? `M${(index + 0.5) * STEP} ${HEIGHT}V${yOf(ms).toFixed(1)}`
        : ""
    )
    .join("");

/** Triangles over the intervals that do not fit: shape, not only color. */
const marks = (strip: readonly number[]) =>
  strip
    .map((ms, index) =>
      ms >= TOP_MS && strip[index - 1] !== ms
        ? `M${(index + 0.5) * STEP} -4l-6 -10h12z`
        : ""
    )
    .join("");

/** The time between readings, as a paper strip that fills from left to right. */
export const SignalStrip = () => {
  const usual = useRef<SVGPathElement>(null);
  const long = useRef<SVGPathElement>(null);
  const over = useRef<SVGPathElement>(null);
  useControllerFrame(() => {
    const strip = stripColumns(
      useChecksStore.getState().signal?.arrivals ?? [],
      COLUMNS
    );
    usual.current?.setAttribute(
      "d",
      bars(strip, (ms) => ms < LONG_MS)
    );
    long.current?.setAttribute(
      "d",
      bars(strip, (ms) => ms >= LONG_MS)
    );
    over.current?.setAttribute("d", marks(strip));
  });
  return (
    <div className="border-2 border-rule bg-card p-3">
      <p className="mb-1 text-sm">{m.tools_signal_axis()}</p>
      <svg
        viewBox={`-2 -18 ${WIDTH + 72} ${HEIGHT + 22}`}
        className="w-full"
        aria-hidden
      >
        {LINES_MS.map((ms) => (
          <g key={ms}>
            <line
              x2={WIDTH}
              y1={yOf(ms)}
              y2={yOf(ms)}
              className="stroke-rule/40"
              strokeDasharray="3 4"
            />
            <text
              x={WIDTH + 6}
              y={yOf(ms) + 5}
              className="fill-foreground type-reading text-[14px]"
            >
              {formatMs(ms)}
            </text>
          </g>
        ))}
        <path ref={usual} className="stroke-rule" strokeWidth={STEP} />
        <path ref={long} className="stroke-signal" strokeWidth={STEP} />
        <path ref={over} className="fill-fault" />
        <path
          d={`M0 0V${HEIGHT}H${WIDTH}`}
          fill="none"
          className="stroke-rule"
          strokeWidth={2}
        />
      </svg>
      <p className="mt-1 text-sm text-muted-foreground">
        {m.tools_signal_key({ limit: formatMs(TOP_MS) })}
      </p>
    </div>
  );
};
