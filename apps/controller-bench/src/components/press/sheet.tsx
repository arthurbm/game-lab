import type { ButtonId, StickId, TriggerId } from "@lab/controller/contract";
import { BUTTONS } from "@lab/controller/contract";
import type { StampTone } from "@lab/ui/components/manual/stamp";
import type { CSSProperties, Ref } from "react";

import type { Step, Verdict } from "@/diagnosis/contract";
import { VERDICT_TONES, buttonName, stepName, verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import {
  background,
  braid,
  circlePath,
  hatchBox,
  hatchCircle,
  rosette,
  travelOf,
  wash,
} from "@/press/geometry";
import type { Box } from "@/press/geometry";
import { INK, PAPER, TINTS } from "@/press/inks";
import {
  BACKGROUND,
  BRAIDS,
  FOOTER_TOP,
  FRAME,
  HOLE_RADIUS,
  ROSETTES,
  ROSETTE_RADIUS,
  SHEET,
  TRIOS,
  WASH,
} from "@/press/layout";
import type { Plate } from "@/press/plate";

/** Words printed on the sheet that do not come from a measurement. */
export interface SheetText {
  serial: string;
  date: string;
  /** The stamp of the whole controller. Absent while the press is running. */
  result?: { label: string; detail: string };
}

/** Only attributes and inline styles from here on: exported files have no CSS. */
const POSTER: CSSProperties = {
  fontFamily: "'Archivo Variable', 'Arial Narrow', sans-serif",
  fontStretch: "62%",
  fontWeight: 800,
};
const PLATE: CSSProperties = {
  fontFamily: "'Archivo Variable', Arial, sans-serif",
  fontStretch: "105%",
  fontWeight: 650,
};
const READING: CSSProperties = {
  fontFamily: "'Azeret Mono Variable', ui-monospace, monospace",
  fontWeight: 500,
};
/** Keeps text readable over the lines behind it. */
const HALO = {
  paintOrder: "stroke",
  stroke: PAPER,
  strokeLinejoin: "round",
  strokeWidth: 9,
} as const;

const FRAME_RIGHT = FRAME.x + FRAME.width;
const FRAME_BOTTOM = FRAME.y + FRAME.height;
const CENTER_X = SHEET.width / 2;

const rectPath = ({ x, y, width, height }: Box) =>
  `M${x} ${y}h${width}v${height}h${-width}Z`;

/** The verdict's symbol, drawn in a 12 by 12 box around the origin. */
const SYMBOLS: Record<StampTone, string> = {
  attention: "M-6 0h3l2-5 3 10 2-5h3",
  fault: "M-5-5 5 5M5-5-5 5",
  offspec: "M-6-5v10M6-5v10M-6 0h12",
  ok: "M-6 0-2 5 6-5",
  untested: "M-6 0h12",
};

const Symbol = ({
  verdict,
  x,
  y,
}: {
  verdict: Verdict;
  x: number;
  y: number;
}) => (
  <path
    d={SYMBOLS[VERDICT_TONES[verdict]]}
    transform={`translate(${x} ${y})`}
    stroke={INK}
    strokeWidth={2.4}
  />
);

/** Name and verdict under an area. Nothing while the press has not reached it. */
const Caption = ({
  name,
  verdict,
  x,
  y,
  pending,
}: {
  name: string;
  verdict: Verdict;
  x: number;
  y: number;
  pending: boolean;
}) => {
  const label = pending ? name : `${name}: ${verdictName(verdict)}`;
  // A set width, so the symbol and the text sit centered as one line.
  const width = label.length * 7.7;
  const half = width / 2;
  return (
    <g>
      {pending ? null : (
        <Symbol verdict={verdict} x={x - half - 11} y={y - 5} />
      )}
      <text
        x={x + (pending ? 0 : 6)}
        y={y}
        fontSize={15.5}
        textLength={width}
        textAnchor="middle"
        fill={INK}
        style={PLATE}
      >
        {label}
      </text>
    </g>
  );
};

/** Paper with the answered presses cut out of it: what is behind shows through. */
const Paper = ({ plate }: { plate: Plate }) => {
  const holes = BUTTONS.flatMap((button) =>
    TRIOS[button].holes
      .slice(0, plate.buttons[button].punched)
      .map((hole) => circlePath(hole, HOLE_RADIUS))
  );
  return (
    <path
      d={`${rectPath(SHEET)}${holes.join("")}`}
      fill={PAPER}
      fillRule="evenodd"
      className="print:fill-white"
    />
  );
};

const RegistrationMark = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth={1.2}>
    <path d="M-15 0H15M0-15V15" />
    <circle r={8.5} />
    <path
      d="M0 0V-8.5A8.5 8.5 0 0 1 8.5 0ZM0 0V8.5A8.5 8.5 0 0 1-8.5 0Z"
      fill={INK}
    />
  </g>
);

const REGISTRATION = [
  { x: 56, y: 62 },
  { x: 944, y: 62 },
  { x: 56, y: 1240 },
  { x: 944, y: 1240 },
];

const Perforation = ({ button, plate }: { button: ButtonId; plate: Plate }) => {
  const { box, holes, side } = TRIOS[button];
  const { doubled, missed, punched, state, stuck } = plate.buttons[button];
  const name = buttonName(button, plate.controller.model);
  const labelX = side === "left" ? box.x + box.width + 14 : box.x - 6;
  const labelY = box.y + box.height / 2;
  const size = Math.min(12.5, box.height / (name.length * 0.56));
  return (
    <g>
      {state === "untested" ? (
        <path d={hatchBox(box, 9)} stroke={INK} strokeWidth={0.9} />
      ) : (
        holes.map(({ x, y }, i) => {
          if (i < punched) {
            return (
              <g key={y} stroke={INK}>
                <circle cx={x} cy={y} r={HOLE_RADIUS} strokeWidth={1.4} />
                {doubled ? (
                  <circle
                    cx={x + 5}
                    cy={y - 4}
                    r={HOLE_RADIUS}
                    strokeWidth={1.4}
                  />
                ) : null}
              </g>
            );
          }
          const blank = i >= holes.length - missed;
          return (
            <g key={y} stroke={INK}>
              <circle
                cx={x}
                cy={y}
                r={HOLE_RADIUS}
                strokeWidth={blank ? 1.6 : 0.8}
                strokeDasharray="3 3"
              />
              {blank ? (
                <path
                  d={`M${x - 5} ${y - 5}l10 10m0-10l-10 10`}
                  strokeWidth={1.6}
                />
              ) : null}
            </g>
          );
        })
      )}
      {stuck && state !== "untested" ? (
        <rect {...box} rx={box.width / 2} stroke={INK} strokeWidth={2.2} />
      ) : null}
      <text
        x={labelX}
        y={labelY}
        fontSize={size}
        textAnchor="middle"
        transform={`rotate(-90 ${labelX} ${labelY})`}
        fill={INK}
        style={PLATE}
      >
        {name}
      </text>
    </g>
  );
};

/** Dial marks every 15 degrees, longer at the four directions. */
const DIAL = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * 2 * Math.PI;
  const from = ROSETTE_RADIUS + 3;
  const to = from + (i % 6 === 0 ? 11 : 5);
  const at = (radius: number) =>
    `${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`;
  return `M${at(from)}L${at(to)}`;
}).join("");

const Rosette = ({ stick, plate }: { stick: StickId; plate: Plate }) => {
  const area = plate.sticks[stick];
  const center = ROSETTES[stick];
  const drawn =
    area.state === "drawn"
      ? rosette(area, plate.design, center, ROSETTE_RADIUS)
      : null;
  const step: Step = { kind: "stick", stick };
  return (
    <g>
      <circle
        cx={center.x}
        cy={center.y}
        r={ROSETTE_RADIUS + 17}
        fill={PAPER}
        className="print:fill-white"
      />
      <circle
        cx={center.x}
        cy={center.y}
        r={ROSETTE_RADIUS}
        stroke={INK}
        strokeWidth={1}
        strokeDasharray={drawn ? undefined : "4 5"}
      />
      <path
        d={DIAL}
        transform={`translate(${center.x} ${center.y})`}
        stroke={INK}
        strokeWidth={1.1}
      />
      {area.state === "untested" ? (
        <path
          d={hatchCircle(center, ROSETTE_RADIUS)}
          stroke={INK}
          strokeWidth={0.9}
        />
      ) : null}
      {area.state === "silent" ? (
        <path
          d={`M${center.x - 26} ${center.y - 26}l52 52m0-52l-52 52`}
          stroke={INK}
          strokeWidth={3}
        />
      ) : null}
      {drawn ? (
        <>
          <path
            d={drawn.middle}
            stroke={TINTS[plate.controller.model]}
            strokeWidth={0.85}
          />
          <path d={drawn.outer} stroke={INK} strokeWidth={0.75} />
          <path d={drawn.core} stroke={INK} strokeWidth={0.75} />
          {/* The true center, to read the drift against. */}
          <path
            d={`M${center.x - 13} ${center.y}h26M${center.x} ${center.y - 13}v26`}
            stroke={PAPER}
            strokeWidth={5}
          />
          <path
            d={`M${center.x - 11} ${center.y}h22M${center.x} ${center.y - 11}v22`}
            stroke={INK}
            strokeWidth={1.6}
          />
        </>
      ) : null}
      <Caption
        name={stepName(step, plate.controller.model)}
        verdict={area.verdict}
        pending={area.state === "pending"}
        x={center.x}
        y={center.y + ROSETTE_RADIUS + 36}
      />
    </g>
  );
};

const Wash = ({ plate, serial }: { plate: Plate; serial: string }) => {
  const { coverage, state, verdict } = plate.touchpad;
  const ink = TINTS[plate.controller.model];
  const drawn = state === "drawn" ? wash(coverage, plate.design, WASH) : null;
  return (
    <g>
      {drawn ? (
        <>
          <path d={drawn.fill} fill={ink} fillOpacity={0.13} />
          <path d={drawn.lines} stroke={ink} strokeWidth={0.9} />
        </>
      ) : null}
      {state === "untested" ? (
        <path d={hatchBox(WASH)} stroke={INK} strokeWidth={0.9} />
      ) : null}
      <rect
        {...WASH}
        stroke={INK}
        strokeWidth={1}
        strokeDasharray={drawn ? undefined : "4 5"}
      />
      {plate.simulated ? (
        // In the middle of the sheet, where it cannot be cropped away.
        <text
          x={CENTER_X}
          y={WASH.y + 89}
          fontSize={88}
          letterSpacing={6}
          textAnchor="middle"
          fill={INK}
          style={POSTER}
          {...HALO}
        >
          {m.press_simulation().toUpperCase()}
        </text>
      ) : null}
      <text
        x={CENTER_X}
        y={WASH.y + (plate.simulated ? 139 : WASH.height / 2 + 17)}
        fontSize={plate.simulated ? 24 : 50}
        letterSpacing={plate.simulated ? 0 : -1.5}
        textAnchor="middle"
        fill={INK}
        style={READING}
        {...HALO}
      >
        {serial}
      </text>
      <Caption
        name={stepName({ kind: "touchpad" })}
        verdict={verdict}
        pending={state === "pending"}
        x={CENTER_X}
        y={WASH.y + WASH.height + 24}
      />
    </g>
  );
};

const Braid = ({ trigger, plate }: { trigger: TriggerId; plate: Plate }) => {
  const area = plate.triggers[trigger];
  const box = BRAIDS[trigger];
  const mirrored = trigger === "r2";
  const drawn = area.state === "drawn";
  const { from, to } = travelOf(area);
  const at = (value: number) =>
    box.x + (mirrored ? 1 - value : value) * box.width;
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const length = i % 5 === 0 ? 9 : 5;
    return `M${at(i / 10)} ${box.y + box.height}v${-length}M${at(i / 10)} ${box.y}v${length}`;
  });
  return (
    <g>
      {area.state === "untested" ? (
        <path d={hatchBox(box)} stroke={INK} strokeWidth={0.9} />
      ) : null}
      {area.state === "silent" ? (
        <path
          d={`M${box.x + box.width / 2 - 20} ${box.y + box.height / 2 - 20}l40 40m0-40l-40 40`}
          stroke={INK}
          strokeWidth={3}
        />
      ) : null}
      {drawn ? (
        <>
          <path
            d={braid(area, plate.design, box, mirrored)}
            stroke={INK}
            strokeWidth={0.85}
          />
          {/* Where it rests and where it stops. */}
          <path
            d={`M${at(from)} ${box.y + box.height / 2 - 14}v28M${at(to)} ${box.y}v${box.height}`}
            stroke={TINTS[plate.controller.model]}
            strokeWidth={3}
          />
        </>
      ) : null}
      <path d={ticks.join("")} stroke={INK} strokeWidth={1} />
      <rect
        {...box}
        stroke={INK}
        strokeWidth={1}
        strokeDasharray={drawn ? undefined : "4 5"}
      />
      <Caption
        name={stepName({ kind: "trigger", trigger }, plate.controller.model)}
        verdict={area.verdict}
        pending={area.state === "pending"}
        x={box.x + box.width / 2}
        y={box.y + box.height + 24}
      />
    </g>
  );
};

const Header = ({ plate, text }: { plate: Plate; text: SheetText }) => {
  const { name } = plate.controller;
  const size = Math.min(128, (FRAME.width - 90) / (name.length * 0.455));
  return (
    <g fill={INK}>
      <text x={FRAME.x + 18} y={84} fontSize={16} style={PLATE}>
        {m.press_sheet_title()}
      </text>
      <text
        x={FRAME_RIGHT - 18}
        y={84}
        fontSize={16}
        textAnchor="end"
        style={PLATE}
      >
        {text.date}
      </text>
      <path d={`M${FRAME.x + 18} 98H${FRAME_RIGHT - 18}`} stroke={INK} />
      <text
        x={CENTER_X}
        y={166 + size * 0.36}
        fontSize={size}
        textAnchor="middle"
        style={POSTER}
      >
        {name.toUpperCase()}
      </text>
    </g>
  );
};

const keyRow = (i: number) => FOOTER_TOP + 32 + i * 33;

/** How to read the sheet when it travels without the page. */
const Key = () => {
  const x = 500;
  return (
    <g fill={INK}>
      <g fill="none" stroke={INK} strokeWidth={1.4}>
        <circle cx={x} cy={keyRow(0)} r={9} />
        <circle cx={x} cy={keyRow(1)} r={9} strokeDasharray="3 3" />
        <path d={`M${x - 4} ${keyRow(1) - 4}l8 8m0-8l-8 8`} />
        <path
          d={hatchBox(
            { height: 18, width: 22, x: x - 11, y: keyRow(2) - 9 },
            6
          )}
          strokeWidth={0.9}
        />
      </g>
      {[m.press_key_punched(), m.press_key_blank(), m.press_key_untested()].map(
        (label, i) => (
          <text
            key={label}
            x={x + 24}
            y={keyRow(i) + 5}
            fontSize={15}
            style={PLATE}
          >
            {label}
          </text>
        )
      )}
    </g>
  );
};

/** Ink density steps, printed beside every job to check the press itself. */
const ControlStrip = ({ ink }: { ink: string }) => (
  <g>
    {[1, 0.7, 0.4, 0.2].map((opacity, i) => (
      <g key={opacity} fillOpacity={opacity}>
        <rect
          x={FRAME.x + 18 + i * 22}
          y={1214}
          width={22}
          height={14}
          fill={INK}
        />
        <rect
          x={FRAME.x + 112 + i * 22}
          y={1214}
          width={22}
          height={14}
          fill={ink}
        />
      </g>
    ))}
  </g>
);

const Footer = ({ plate, text }: { plate: Plate; text: SheetText }) => (
  <g>
    <path
      d={`M${FRAME.x + 18} ${FOOTER_TOP}H${FRAME_RIGHT - 18}`}
      stroke={INK}
    />
    {text.result ? (
      <g fill={INK}>
        <text
          x={FRAME.x + 18}
          y={FOOTER_TOP + 58}
          fontSize={Math.min(50, 330 / (text.result.label.length * 0.43))}
          style={POSTER}
        >
          {text.result.label.toUpperCase()}
        </text>
        <text x={FRAME.x + 18} y={FOOTER_TOP + 90} fontSize={17} style={PLATE}>
          {text.result.detail}
        </text>
      </g>
    ) : null}
    <Key />
    <ControlStrip ink={TINTS[plate.controller.model]} />
  </g>
);

/** The printed sheet, without the svg around it. */
export const Sheet = ({ plate, text }: { plate: Plate; text: SheetText }) => (
  <g fill="none" strokeLinecap="round">
    <Paper plate={plate} />
    {REGISTRATION.map((mark) => (
      <RegistrationMark key={`${mark.x} ${mark.y}`} {...mark} />
    ))}
    <rect {...FRAME} stroke={INK} strokeWidth={3} />
    <rect
      x={FRAME.x + 6}
      y={FRAME.y + 6}
      width={FRAME.width - 12}
      height={FRAME_BOTTOM - FRAME.y - 12}
      stroke={INK}
      strokeWidth={0.8}
    />
    <Header plate={plate} text={text} />
    <path
      d={background(plate.design, BACKGROUND)}
      stroke={INK}
      strokeOpacity={0.3}
      strokeWidth={0.7}
    />
    <Rosette stick="left" plate={plate} />
    <Rosette stick="right" plate={plate} />
    <Wash plate={plate} serial={text.serial} />
    <Braid trigger="l2" plate={plate} />
    <Braid trigger="r2" plate={plate} />
    {BUTTONS.map((button) => (
      <Perforation key={button} button={button} plate={plate} />
    ))}
    <Footer plate={plate} text={text} />
  </g>
);

/** The finished engraving. It exports as it is: see src/press/export.ts. */
export const Engraving = ({
  plate,
  text,
  label,
  className,
  ref,
}: {
  plate: Plate;
  text: SheetText;
  /** The picture in words. The legend on the page has the details. */
  label: string;
  className?: string;
  ref?: Ref<SVGSVGElement>;
}) => (
  <svg
    ref={ref}
    xmlns="http://www.w3.org/2000/svg"
    viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an <img> could not use the page's fonts, nor show the paper's holes
    role="img"
    aria-label={label}
    className={className}
  >
    <Sheet plate={plate} text={text} />
  </svg>
);
