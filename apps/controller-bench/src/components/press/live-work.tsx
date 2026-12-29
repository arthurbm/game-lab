/** What the player's hands do to the sheet, drawn over it on every frame. */

import type { StickId, TriggerId } from "@lab/controller/contract";
import { useRef } from "react";

import type { Step } from "@/diagnosis/contract";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { braid, clamp } from "@/press/geometry";
import { INK, TINTS } from "@/press/inks";
import {
  BRAIDS,
  HOLE_RADIUS,
  ROSETTES,
  ROSETTE_RADIUS,
  TRIOS,
  WASH,
} from "@/press/layout";
import type { Plate } from "@/press/plate";
import { useTestStore } from "@/stores/test-session";

const isRunning = () => useTestStore.getState().stage === "running";

/** The stylus holder repeats the line at these scales: the guilloche. */
const ECHOES = [1, 0.93, 0.86, 0.79, 0.72, 0.65];
/** Shorter moves than this add nothing to the line, in sheet units. */
const MIN_MOVE = 1.5;

const LiveRosette = ({ stick, ink }: { stick: StickId; ink: string }) => {
  const lines = useRef<(SVGPathElement | null)[]>([]);
  const nib = useRef<SVGCircleElement>(null);
  const trail = useRef({ path: "", x: Number.NaN, y: Number.NaN });
  const center = ROSETTES[stick];

  useControllerFrame(({ sticks, t }) => {
    if (t === 0 || !isRunning()) {
      return;
    }
    const x = clamp(sticks[stick].x, -1) * ROSETTE_RADIUS;
    const y = clamp(sticks[stick].y, -1) * ROSETTE_RADIUS;
    nib.current?.setAttribute("cx", x.toFixed(1));
    nib.current?.setAttribute("cy", y.toFixed(1));
    const { current } = trail;
    if (Math.hypot(x - current.x, y - current.y) < MIN_MOVE) {
      return;
    }
    const command = current.path === "" ? "M" : "L";
    current.path += `${command}${x.toFixed(1)} ${y.toFixed(1)}`;
    current.x = x;
    current.y = y;
    for (const line of lines.current) {
      line?.setAttribute("d", current.path);
    }
  });

  return (
    <g transform={`translate(${center.x} ${center.y})`} fill="none">
      {ECHOES.map((scale, i) => (
        <path
          key={scale}
          ref={(element) => {
            lines.current[i] = element;
          }}
          transform={`scale(${scale}) rotate(${i * 5})`}
          stroke={i % 2 === 0 ? INK : ink}
          strokeWidth={1.3}
          strokeLinejoin="round"
        />
      ))}
      <circle
        ref={nib}
        r={9}
        className="fill-signal"
        stroke={INK}
        strokeWidth={2}
      />
    </g>
  );
};

const LiveBraid = ({
  trigger,
  plate,
}: {
  trigger: TriggerId;
  plate: Plate;
}) => {
  const line = useRef<SVGPathElement>(null);
  const plunger = useRef<SVGLineElement>(null);
  const reached = useRef(0);
  const box = BRAIDS[trigger];
  const mirrored = trigger === "r2";
  const { rest } = plate.triggers[trigger];
  const start = mirrored ? box.x + box.width : box.x;

  useControllerFrame(({ triggers, t }) => {
    if (t === 0 || !isRunning()) {
      return;
    }
    const value = clamp(triggers[trigger]);
    const x = box.x + (mirrored ? 1 - value : value) * box.width;
    plunger.current?.setAttribute("x1", x.toFixed(1));
    plunger.current?.setAttribute("x2", x.toFixed(1));
    if (value > reached.current) {
      reached.current = value;
      line.current?.setAttribute(
        "d",
        braid({ max: value, rest }, plate.design, box, mirrored)
      );
    }
  });

  return (
    <g fill="none">
      <path ref={line} stroke={INK} strokeWidth={0.85} />
      <line
        ref={plunger}
        x1={start}
        x2={start}
        y1={box.y - 10}
        y2={box.y + box.height + 10}
        className="stroke-signal"
        strokeWidth={5}
      />
    </g>
  );
};

const LiveWash = ({ ink }: { ink: string }) => {
  const stroke = useRef<SVGPathElement>(null);
  const path = useRef("");
  const last = useRef(new Map<number, string>());

  useControllerFrame(({ touches, t }) => {
    if (t === 0 || !isRunning()) {
      last.current.clear();
      return;
    }
    const now = new Map<number, string>();
    for (const { id, x, y } of touches) {
      const point = `${(WASH.x + clamp(x) * WASH.width).toFixed(1)} ${(WASH.y + clamp(y) * WASH.height).toFixed(1)}`;
      const from = last.current.get(id) ?? point;
      // A still finger adds nothing.
      if (from !== point || !last.current.has(id)) {
        path.current += `M${from}L${point}`;
      }
      now.set(id, point);
    }
    last.current = now;
    stroke.current?.setAttribute("d", path.current);
  });

  return (
    <path
      ref={stroke}
      fill="none"
      stroke={ink}
      strokeOpacity={0.38}
      strokeWidth={26}
      strokeLinecap="round"
    />
  );
};

/** The spot under the punch, and the strike of each answered press. */
const LivePunch = ({
  step,
  plate,
}: {
  step: Extract<Step, { kind: "button" }>;
  plate: Plate;
}) => {
  const { box, holes } = TRIOS[step.button];
  const { punched } = plate.buttons[step.button];
  return (
    <g fill="none">
      <rect
        x={box.x}
        y={box.y - 2}
        width={box.width}
        height={box.height + 4}
        rx={box.width / 2}
        className="stroke-signal"
        strokeWidth={4}
      />
      {holes.slice(0, punched).map(({ x, y }) => (
        <circle
          key={y}
          cx={x}
          cy={y}
          r={HOLE_RADIUS + 1}
          className="motion-safe:animate-stamp"
          style={{ transformBox: "fill-box", transformOrigin: "center" }}
          stroke={INK}
          strokeWidth={3}
        />
      ))}
    </g>
  );
};

/** Give it a new `key` per step, so nothing of the last one stays. */
export const LiveWork = ({ step, plate }: { step: Step; plate: Plate }) => {
  const ink = TINTS[plate.controller.model];
  switch (step.kind) {
    case "rest": {
      return null;
    }
    case "button": {
      return <LivePunch step={step} plate={plate} />;
    }
    case "trigger": {
      return <LiveBraid trigger={step.trigger} plate={plate} />;
    }
    case "stick": {
      return <LiveRosette stick={step.stick} ink={ink} />;
    }
    case "touchpad": {
      return <LiveWash ink={ink} />;
    }
    default: {
      return step satisfies never;
    }
  }
};
