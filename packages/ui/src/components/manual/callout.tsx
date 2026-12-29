import { cn } from "cn";
import { useCallback, useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";

export type CalloutSide = "left" | "right" | "top" | "bottom";

export interface CalloutAnchor {
  x: number;
  y: number;
  visible: boolean;
}

interface LabelBox {
  x: number;
  y: number;
}

export interface CalloutApi {
  /** The area that holds the drawing and the labels. */
  stageRef: RefObject<HTMLDivElement | null>;
  /** The drawing element: anchors are relative to its corner. */
  drawingRef: RefObject<HTMLDivElement | null>;
  linesRef: RefObject<SVGSVGElement | null>;
  /** Call it on every frame. Writes to the SVG without a re-render. */
  update: (anchors: Partial<Record<string, CalloutAnchor>>) => void;
}

/** Where the line leaves the label, relative to the stage. */
const labelBox = (side: CalloutSide, rect: DOMRect, origin: DOMRect) => {
  const box = {
    x: rect.x + rect.width / 2 - origin.x,
    y: rect.y + rect.height / 2 - origin.y,
  };
  switch (side) {
    case "left": {
      return { ...box, x: rect.right - origin.x };
    }
    case "right": {
      return { ...box, x: rect.left - origin.x };
    }
    case "top": {
      return { ...box, y: rect.bottom - origin.y };
    }
    default: {
      return { ...box, y: rect.top - origin.y };
    }
  }
};

const ELBOW = 18;

/** The short straight stretch before the line turns toward the part. */
const bendFrom = (side: CalloutSide, { x, y }: LabelBox) => {
  switch (side) {
    case "left": {
      return `H${(x + ELBOW).toFixed(1)}`;
    }
    case "right": {
      return `H${(x - ELBOW).toFixed(1)}`;
    }
    case "top": {
      return `V${(y + ELBOW / 2).toFixed(1)}`;
    }
    default: {
      return `V${(y - ELBOW / 2).toFixed(1)}`;
    }
  }
};

/** Connects `CalloutLabel` elements to points on a drawing that moves. */
export const useCallouts = (): CalloutApi => {
  const stageRef = useRef<HTMLDivElement>(null);
  const drawingRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<SVGSVGElement>(null);
  const boxes = useRef<Map<string, LabelBox> | null>(null);
  const offset = useRef({ x: 0, y: 0 });

  const measure = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    const origin = stage.getBoundingClientRect();
    const drawing = drawingRef.current?.getBoundingClientRect() ?? origin;
    offset.current = { x: drawing.x - origin.x, y: drawing.y - origin.y };
    const next = new Map<string, LabelBox>();
    for (const label of stage.querySelectorAll<HTMLElement>("[data-callout]")) {
      const rect = label.getBoundingClientRect();
      // A label hidden at this screen size does not take part.
      if (rect.width > 0) {
        const side = label.dataset.side as CalloutSide;
        next.set(label.dataset.callout ?? "", labelBox(side, rect, origin));
      }
    }
    boxes.current = next;
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return;
    }
    const forget = () => {
      boxes.current = null;
    };
    const resize = new ResizeObserver(forget);
    resize.observe(stage);
    const mutation = new MutationObserver(forget);
    mutation.observe(stage, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-callout"],
    });
    void document.fonts.ready.then(forget);
    return () => {
      resize.disconnect();
      mutation.disconnect();
    };
  }, []);

  const update = useCallback<CalloutApi["update"]>(
    (anchors) => {
      if (!boxes.current) {
        measure();
      }
      const svg = linesRef.current;
      if (!svg || !boxes.current) {
        return;
      }
      for (const line of svg.children) {
        const id = (line as SVGElement).dataset.line ?? "";
        const box = boxes.current.get(id);
        const anchor = anchors[id];
        if (!box || !anchor) {
          line.setAttribute("visibility", "hidden");
          continue;
        }
        const ax = anchor.x + offset.current.x;
        const ay = anchor.y + offset.current.y;
        const side = (line as SVGElement).dataset.side as CalloutSide;
        const d = `M${box.x.toFixed(1)} ${box.y.toFixed(1)}${bendFrom(side, box)}L${ax.toFixed(1)} ${ay.toFixed(1)}`;
        line.setAttribute("visibility", "visible");
        line.toggleAttribute("data-behind", !anchor.visible);
        for (const path of line.querySelectorAll("path")) {
          path.setAttribute("d", d);
        }
        const end = line.querySelector("circle");
        end?.setAttribute("cx", ax.toFixed(1));
        end?.setAttribute("cy", ay.toFixed(1));
      }
    },
    [measure]
  );

  return useMemo(() => ({ stageRef, drawingRef, linesRef, update }), [update]);
};

/** The layer of leader lines. Children: CalloutLine. */
export const CalloutLines = ({
  api: { linesRef },
  children,
  className,
}: {
  api: CalloutApi;
  children: React.ReactNode;
  className?: string;
}) => (
  <svg
    ref={linesRef}
    aria-hidden
    className={cn(
      "pointer-events-none absolute inset-0 size-full overflow-visible",
      className
    )}
  >
    {children}
  </svg>
);

/** A label's line. It turns dashed when the part is behind the drawing. */
export const CalloutLine = ({
  id,
  side,
  active = false,
  className,
}: {
  id: string;
  side: CalloutSide;
  active?: boolean;
  className?: string;
}) => (
  <g
    data-line={id}
    data-side={side}
    data-active={active || undefined}
    visibility="hidden"
    className={cn("group/line", className)}
  >
    {/* Outlined in the paper color so the line reads over the drawing. */}
    <path fill="none" className="stroke-background/70" strokeWidth={4} />
    <path
      fill="none"
      className="stroke-rule [stroke-width:1.1] group-data-behind/line:[stroke-dasharray:4_4] group-data-active/line:stroke-signal group-data-active/line:[stroke-width:3]"
    />
    <circle
      r={3}
      className="fill-background stroke-rule [stroke-width:1.4] group-data-active/line:fill-signal"
    />
  </g>
);

/** A position number in a circle, as in a parts list. */
export const Balloon = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => (
  <span
    className={cn(
      "inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-current type-reading text-xs leading-none",
      className
    )}
  >
    {children}
  </span>
);

/** A part's label, lit while `active`. */
export const CalloutLabel = ({
  id,
  side,
  position,
  children,
  reading,
  active = false,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "id"> & {
  id: string;
  side: CalloutSide;
  position: React.ReactNode;
  reading?: React.ReactNode;
  active?: boolean;
}) => (
  <div
    data-callout={id}
    data-side={side}
    data-active={active || undefined}
    className={cn(
      "flex items-center gap-2 border border-rule bg-background px-1.5 py-1 text-sm leading-tight data-active:bg-signal data-active:text-signal-foreground",
      side === "right" && "flex-row-reverse",
      className
    )}
    {...props}
  >
    <Balloon>{position}</Balloon>
    <span
      className={cn(
        "min-w-0 flex-1 font-semibold",
        side === "right" && "text-right"
      )}
    >
      {children}
    </span>
    {reading ? (
      <span className="type-reading text-xs whitespace-nowrap">{reading}</span>
    ) : null}
  </div>
);
