import { useEffect, useLayoutEffect, useRef } from "react";

import type { Step } from "@/diagnosis/contract";
import { stepKey } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import type { Box } from "@/press/geometry";
import { BED, SHEET, cameraFor, workArea } from "@/press/layout";
import { prefersStill } from "@/press/motion";
import type { Plate } from "@/press/plate";
import { useTestStore } from "@/stores/test-session";

import { LiveWork } from "./live-work";
import { Sheet } from "./sheet";

const CAMERA_MS = 700;

const viewBoxOf = ({ x, y, width, height }: Box) =>
  [x, y, width, height].map((value) => value.toFixed(1)).join(" ");

const between = (from: Box, to: Box, at: number): Box => ({
  height: from.height + (to.height - from.height) * at,
  width: from.width + (to.width - from.width) * at,
  x: from.x + (to.x - from.x) * at,
  y: from.y + (to.y - from.y) * at,
});

/** Moves to the work area. With reduced motion it is simply there. */
const useCamera = (step: Step) => {
  const svg = useRef<SVGSVGElement>(null);
  const shown = useRef<Box>(null);
  useLayoutEffect(() => {
    const to = cameraFor(step);
    const from = shown.current ?? to;
    const show = (box: Box) => {
      shown.current = box;
      svg.current?.setAttribute("viewBox", viewBoxOf(box));
    };
    if (from === to || prefersStill()) {
      show(to);
      return;
    }
    const start = performance.now();
    let pending = 0;
    const move = (now: number) => {
      const at = Math.min(1, Math.max(0, now - start) / CAMERA_MS);
      show(between(from, to, at * at * (3 - 2 * at)));
      if (at < 1) {
        pending = requestAnimationFrame(move);
      }
    };
    pending = requestAnimationFrame(move);
    return () => cancelAnimationFrame(pending);
  }, [step]);
  return svg;
};

/** The sheet goes in crooked and settles as the rest measurement advances. */
const useAlignment = (step: Step) => {
  const sheet = useRef<SVGGElement>(null);
  useEffect(() => {
    if (step.kind !== "rest" || prefersStill()) {
      return;
    }
    const lean = (off: number) => {
      if (sheet.current) {
        sheet.current.style.transform = `translate(${off * -30}px, ${off * 22}px) rotate(${off * -2.4}deg)`;
      }
    };
    const place = () => {
      const progress = useTestStore.getState().session?.stepProgress ?? 1;
      lean((1 - progress) ** 2);
    };
    place();
    const unsubscribe = useTestStore.subscribe(place);
    return () => {
      unsubscribe();
      lean(0);
    };
  }, [step]);
  return sheet;
};

const RAIL_TICKS = Array.from(
  { length: 27 },
  (_, i) =>
    `M-62 ${i * 50}h${i % 5 === 0 ? 26 : 14}M1062 ${i * 50}h${i % 5 === 0 ? -26 : -14}`
).join("");

const Bed = () => (
  <g fill="none" className="stroke-rule">
    <rect {...BED} className="fill-secondary" strokeWidth={3} />
    <path d={RAIL_TICKS} strokeWidth={2} />
    <rect {...SHEET} x={9} y={11} stroke="none" className="fill-black/35" />
  </g>
);

/** The beam travels to the work and its head stops over it. */
const Beam = ({ step }: { step: Step }) => {
  const area = workArea(step);
  const parked = step.kind === "rest";
  const x = area.x + area.width / 2;
  const y = parked ? BED.y + 14 : area.y - 27;
  const travel = "motion-safe:transition-transform motion-safe:duration-700";
  return (
    <g
      className={travel}
      style={{ transform: `translateY(${y}px)` }}
      strokeWidth={2.5}
    >
      <rect
        x={BED.x}
        width={BED.width}
        height={14}
        className="fill-card stroke-rule"
      />
      <g className={travel} style={{ transform: `translateX(${x}px)` }}>
        <path
          d="M-30-7h60v28h-22l-8 8-8-8h-22Z"
          className="fill-signal stroke-rule"
        />
      </g>
    </g>
  );
};

/** The press at work. What it shows is also written beside it. */
export const PressView = ({
  step,
  plate,
  className,
}: {
  step: Step;
  plate: Plate;
  className?: string;
}) => {
  const svg = useCamera(step);
  const sheet = useAlignment(step);
  return (
    <svg
      ref={svg}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- an <img> cannot be drawn on every frame
      role="img"
      aria-label={m.press_view_label()}
      className={className}
    >
      <Bed />
      <g
        ref={sheet}
        className="motion-safe:transition-transform motion-safe:duration-300"
        style={{ transformOrigin: "500px 650px" }}
      >
        <Sheet plate={plate} text={{ date: "", serial: "" }} />
      </g>
      <Beam step={step} />
      <LiveWork key={stepKey(step)} step={step} plate={plate} />
    </svg>
  );
};
