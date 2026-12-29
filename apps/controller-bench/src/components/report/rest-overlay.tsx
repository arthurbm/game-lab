import type { StickId } from "@lab/controller/contract";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";

import type { Report, StickResult } from "@/diagnosis/contract";
import { formatPercent } from "@/diagnosis/format";
import { centerOffset } from "@/diagnosis/results";
import { STICK_CENTER_MAX } from "@/diagnosis/thresholds";
import { stepName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

const R = 100;
/** Zoomed in: a rest position matters long before it is far from the center. */
const SCALES = [0.2, 0.5, 1];

const place = ({ rest }: StickResult, scale: number) => {
  // An imported file can hold any number: keep the mark inside the drawing.
  const distance = Math.max(1, Math.hypot(rest.x, rest.y) / scale);
  return {
    x: (rest.x / scale / distance) * R,
    y: (rest.y / scale / distance) * R,
  };
};

/** Before is an open square, after a filled circle: shape, not only color. */
const BeforeMark = () => (
  <rect
    x={-7}
    y={-7}
    width={14}
    height={14}
    className="fill-card stroke-rule"
    strokeWidth={2.5}
  />
);
const AfterMark = () => (
  <circle r={7} className="fill-signal stroke-rule" strokeWidth={2} />
);

const Key = ({
  children,
  label,
  value,
}: {
  children: React.ReactNode;
  label: string;
  value: string;
}) => (
  <li className="flex items-center gap-2">
    <svg viewBox="-10 -10 20 20" className="size-5 shrink-0" aria-hidden>
      {children}
    </svg>
    <span>
      <span className="font-semibold">{label}</span>: {value}
    </span>
  </li>
);

/** Both rest positions of one stick on the same target. */
export const RestOverlay = ({
  before,
  after,
  stick,
  figure,
}: {
  before: Report;
  after: Report;
  stick: StickId;
  figure: string;
}) => {
  const [from, to] = [
    before.results.sticks[stick],
    after.results.sticks[stick],
  ];
  const offsets = [centerOffset(from), centerOffset(to)];
  const scale = SCALES.find((s) => Math.max(...offsets) <= s) ?? 1;
  const [a, b] = [place(from, scale), place(to, scale)];
  const readings = offsets.map((offset) =>
    m.reports_compare_plot_reading({ distance: formatPercent(offset) })
  );
  return (
    <figure className="flex min-w-0 flex-col border border-rule print:break-inside-avoid">
      <div className="flex justify-center paper-grid p-4">
        <svg
          viewBox="-116 -116 232 232"
          className="w-full max-w-72"
          aria-hidden
        >
          <circle r={R} className="fill-card stroke-rule" strokeWidth={2} />
          <path
            d={`M${-R} 0H${R}M0 ${-R}V${R}`}
            className="stroke-rule/40"
            strokeWidth={1}
          />
          <circle
            r={(STICK_CENTER_MAX / scale) * R}
            fill="none"
            className="stroke-rule"
            strokeDasharray="5 4"
            strokeWidth={1.25}
          />
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            className="stroke-rule"
            strokeWidth={2}
          />
          <g transform={`translate(${a.x} ${a.y})`}>
            <BeforeMark />
          </g>
          <g transform={`translate(${b.x} ${b.y})`}>
            <AfterMark />
          </g>
        </svg>
      </div>
      <figcaption className="flex flex-col gap-2 border-t border-rule p-3 text-sm">
        <FigureCaption figure={figure}>
          {m.reports_compare_plot_caption({
            stick: stepName({ kind: "stick", stick }, after.controller.model),
          })}
        </FigureCaption>
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          <Key label={m.reports_compare_before()} value={readings[0]}>
            <BeforeMark />
          </Key>
          <Key label={m.reports_compare_after()} value={readings[1]}>
            <AfterMark />
          </Key>
        </ul>
        <p className="text-muted-foreground">
          {m.reports_compare_plot_scale({
            limit: formatPercent(STICK_CENTER_MAX),
            outer: formatPercent(scale),
          })}
        </p>
      </figcaption>
    </figure>
  );
};
