import { stepKey } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { hatchBox } from "@/press/geometry";
import { INK, TINTS } from "@/press/inks";
import { FOOTER_TOP, FRAME } from "@/press/layout";
import type { Plate } from "@/press/plate";
import { PLATE, POSTER } from "@/press/type";

import { Badge } from "./callouts";

const LEFT = FRAME.x + 18;
const RIGHT = FRAME.x + FRAME.width - 18;
const KEY_Y = FRAME.y + FRAME.height - 30;

/** How to read the sheet when it travels without the page. */
const Key = () => (
  <g fill={INK}>
    <path d={`M${LEFT} ${KEY_Y - 24}H${RIGHT}`} stroke={INK} />
    {[m.press_key_punched(), m.press_key_blank(), m.press_key_untested()].map(
      (label, i) => {
        const x = LEFT + 9 + [0, 236, 522][i];
        return (
          <g key={label}>
            <g fill="none" stroke={INK} strokeWidth={1.4}>
              {i === 0 ? <circle cx={x} cy={KEY_Y} r={8} /> : null}
              {i === 1 ? (
                <>
                  <circle cx={x} cy={KEY_Y} r={8} strokeDasharray="3 3" />
                  <path d={`M${x - 4} ${KEY_Y - 4}l8 8m0-8l-8 8`} />
                </>
              ) : null}
              {i === 2 ? (
                <path
                  d={hatchBox(
                    { height: 16, width: 20, x: x - 9, y: KEY_Y - 8 },
                    6
                  )}
                  strokeWidth={0.9}
                />
              ) : null}
            </g>
            <text x={x + 18} y={KEY_Y + 5} fontSize={14.5} style={PLATE}>
              {label}
            </text>
          </g>
        );
      }
    )}
  </g>
);

/** Ink density steps, printed beside every job to check the press itself. */
const ControlStrip = ({ ink }: { ink: string }) => (
  <g>
    {[INK, ink].flatMap((fill, row) =>
      [1, 0.7, 0.4, 0.2].map((opacity, i) => (
        <rect
          key={`${fill} ${opacity}`}
          x={RIGHT - 176 + (row * 4 + i) * 22}
          y={FOOTER_TOP + 14}
          width={22}
          height={12}
          fill={fill}
          fillOpacity={opacity}
        />
      ))
    )}
  </g>
);

const MAX_LINES = 3;
const LINE_HEIGHT = 47;
/** Average width of a letter in the poster type, as a share of its size. */
const LETTER = 0.455;

/** The faults in words, big enough for a thumbnail of the picture. */
const Findings = ({ findings }: Pick<Plate, "findings">) => {
  const shown = findings.slice(0, MAX_LINES);
  const more = findings.length - shown.length;
  const lines = shown.map(({ name, reason }) =>
    m.press_find_line({ name, reason })
  );
  const longest = Math.max(...lines.map((line) => line.length));
  const width = RIGHT - LEFT - 46 - (more > 0 ? 64 : 0);
  const size = Math.min(
    shown.length === 1 ? 58 : 42,
    width / (longest * LETTER)
  );
  const top = FOOTER_TOP + (shown.length === 1 ? 112 : 78);
  return (
    <g fill={INK}>
      {shown.map(({ number, step }, i) => {
        const y = top + i * LINE_HEIGHT;
        return (
          <g key={stepKey(step)}>
            <Badge number={number} x={LEFT + 17} y={y} />
            <text
              x={LEFT + 46}
              y={y + size * 0.36}
              fontSize={size}
              style={POSTER}
            >
              {lines[i]}
            </text>
          </g>
        );
      })}
      {more > 0 ? (
        <text
          x={RIGHT}
          y={top + (MAX_LINES - 1) * LINE_HEIGHT + 15}
          fontSize={42}
          textAnchor="end"
          style={POSTER}
        >
          {`+${more}`}
        </text>
      ) : null}
    </g>
  );
};

export const Footer = ({
  plate,
  result,
}: {
  plate: Plate;
  /** The stamp of the whole controller. Absent while the press is running. */
  result?: { label: string; detail: string };
}) => {
  const { controller, findings } = plate;
  const failed = findings.length > 0;
  return (
    <g fill={INK}>
      <path d={`M${LEFT} ${FOOTER_TOP}H${RIGHT}`} stroke={INK} />
      {failed ? <Findings findings={findings} /> : null}
      {result ? (
        <text x={LEFT} y={FOOTER_TOP + 27} fontSize={17} style={PLATE}>
          {failed ? `${result.label} · ${result.detail}` : result.detail}
        </text>
      ) : null}
      {result && !failed ? (
        <text
          x={LEFT}
          y={FOOTER_TOP + 134}
          fontSize={Math.min(
            76,
            (RIGHT - LEFT) / (result.label.length * LETTER)
          )}
          style={POSTER}
        >
          {result.label.toUpperCase()}
        </text>
      ) : null}
      <ControlStrip ink={TINTS[controller.model]} />
      <Key />
    </g>
  );
};
