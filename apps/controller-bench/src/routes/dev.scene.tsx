import { FULL_DUALSHOCK4, BUTTONS, emptyFrame } from "@lab/controller/contract";
import type { ButtonId, ControllerFrame } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Verdict } from "@/diagnosis/contract";
import { buttonName } from "@/lib/parts";
import type {
  Anchors,
  PartId,
  SceneGestures,
  ScenePalette,
} from "@/scene/contract";
import { ControllerScene, recentreMotion } from "@/scene/controller-scene";
import { ControllerStill } from "@/scene/controller-still";
import { DRAWN_MODELS } from "@/scene/models";
import type { DrawnModel } from "@/scene/models/types";
import { PART_IDS } from "@/scene/parts";

/**
 * The 3D scene's workbench: moves the store by hand, with no controller. An
 * internal tool, so its text stays here, in English.
 */

const VERDICTS = Object.keys(VERDICT_LABELS) as Verdict[];

interface Bench {
  model: DrawnModel;
  /** Shows the static drawing instead of the scene. */
  still: boolean;
  theme: "light" | "dark";
  view: "live" | "guided" | "static";
  target: PartId | null;
  focus: PartId | null;
  suspects: PartId[];
  interactive: boolean;
  explode: number;
  followMotion: boolean;
  verdicts: boolean;
  anchors: boolean;
  /** false: the bench ignores the connected controller; only its own buttons count. */
  realController: boolean;
}

type FramePatch = Partial<
  Omit<ControllerFrame, "buttons" | "presses"> & { pressed: ButtonId[] }
>;

declare global {
  interface Window {
    /** Used to automate the bench in a test browser. */
    sceneBench?: {
      set: (patch: Partial<Bench>) => void;
      frame: (patch: FramePatch) => void;
      tap: (button: ButtonId) => void;
      anchors: () => Anchors;
      recentre: () => void;
    };
  }
}

const ignore = () => {
  // The bench owns the store while it is open.
};

const applyToStore = useControllerStore.getState().apply;

const applyFrame = (change: (frame: ControllerFrame) => void) => {
  const next = structuredClone(useControllerStore.getState().frame);
  next.t = performance.now();
  change(next);
  applyToStore({ type: "frame", frame: next });
};

const setPressed = (frame: ControllerFrame, id: ButtonId, down: boolean) => {
  if (down && !frame.buttons[id]) {
    frame.presses[id] += 1;
  }
  frame.buttons[id] = down;
};

/** What a page has to do with the gestures: write them to the store. */
const INTERACTIVE: SceneGestures = {
  onPartPress: (part, down) =>
    applyFrame((frame) => setPressed(frame, part, down)),
  onStickMove: (stick, position) =>
    applyFrame((frame) => {
      frame.sticks[stick] = position ?? { x: 0, y: 0 };
    }),
  onTriggerMove: (trigger, value) =>
    applyFrame((frame) => {
      frame.triggers[trigger] = value;
    }),
};

const MODEL_OPTIONS = Object.fromEntries(
  DRAWN_MODELS.map(({ id, name }) => [id, name])
) as Partial<Record<DrawnModel, string>>;

/** The bench's palettes are its own, not the theme's. */
const stillColours = (palette: ScenePalette) =>
  ({
    "--still-body": palette.body,
    "--still-ink": palette.ink,
    "--still-part": palette.part,
    "--still-shade": palette.bodyShade,
    background: palette.paper,
  }) as CSSProperties;

const PART_OPTIONS = {
  "": "None",
  ...Object.fromEntries(PART_IDS.map((id) => [id, id])),
};

const SceneBench = () => {
  const [bench, setBench] = useState<Bench>({
    model: "dualshock4",
    still: false,
    theme: "light",
    view: "live",
    target: null,
    focus: null,
    suspects: [],
    interactive: false,
    explode: 0,
    followMotion: false,
    verdicts: false,
    anchors: false,
    realController: false,
  });
  const palette = PALETTES[bench.theme];
  const anchors = useRef<Anchors>({});
  const marks = useRef(new Map<PartId, HTMLSpanElement>());
  const patch = useCallback(
    (change: Partial<Bench>) => setBench((now) => ({ ...now, ...change })),
    []
  );

  const { model, realController } = bench;
  useEffect(() => {
    if (realController) {
      return;
    }
    // The controller reading lives on the whole page. Unless silenced, it would
    // erase at once what the bench writes to the store.
    useControllerStore.setState({ apply: ignore });
    applyToStore({
      type: "connected",
      info: {
        name: "Scene bench",
        model,
        source: "simulator",
        capabilities: FULL_DUALSHOCK4,
        hardwareVersion: null,
        firmwareVersion: null,
        connection: "usb",
        battery: null,
      },
    });
    const frame = emptyFrame();
    frame.motion.accel.y = 1;
    applyToStore({ type: "frame", frame });
    return () => useControllerStore.setState({ apply: applyToStore });
  }, [model, realController]);

  useEffect(() => {
    window.sceneBench = {
      set: patch,
      frame: ({ pressed, ...rest }) =>
        applyFrame((next) => {
          Object.assign(next, rest);
          if (pressed) {
            for (const id of BUTTONS) {
              setPressed(next, id, pressed.includes(id));
            }
          }
        }),
      tap: (id) =>
        applyFrame((next) => {
          next.presses[id] += 1;
        }),
      anchors: () => anchors.current,
      recentre: recentreMotion,
    };
    return () => {
      delete window.sceneBench;
    };
  }, [patch]);

  const onAnchors = useCallback((next: Anchors) => {
    anchors.current = next;
    for (const [id, mark] of marks.current) {
      const anchor = next[id];
      if (!anchor) {
        // This controller does not have the part.
        mark.style.opacity = "0";
        continue;
      }
      mark.style.transform = `translate(${anchor.x}px, ${anchor.y}px)`;
      mark.style.opacity = anchor.visible ? "1" : "0.12";
    }
  }, []);

  const verdicts = bench.verdicts
    ? Object.fromEntries(
        PART_IDS.map((id, i) => [id, VERDICTS[(i * 2) % VERDICTS.length]])
      )
    : undefined;

  return (
    <main
      style={{ background: palette.paper, color: palette.ink }}
      className="fixed inset-0 z-50 grid grid-cols-1 grid-rows-2 text-sm md:grid-cols-[1fr_17rem] md:grid-rows-1"
    >
      <div className="relative min-w-0">
        <ControllerScene
          className="h-full w-full"
          model={bench.model}
          palette={palette}
          view={bench.view}
          target={bench.target}
          explode={bench.explode}
          followMotion={bench.followMotion}
          verdicts={verdicts}
          onAnchors={onAnchors}
          focus={bench.focus}
          suspects={bench.suspects}
          {...(bench.interactive ? INTERACTIVE : {})}
        />
        {bench.still && (
          <ControllerStill
            model={bench.model}
            className="absolute inset-0 size-full"
            style={stillColours(palette)}
          />
        )}
        {bench.anchors && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            {PART_IDS.map((id) => (
              <span
                key={id}
                ref={(element) => {
                  if (element) {
                    marks.current.set(id, element);
                  } else {
                    marks.current.delete(id);
                  }
                }}
                className="absolute top-0 left-0 text-xs whitespace-nowrap"
              >
                <i
                  className="absolute -top-1 -left-1 size-2 rounded-full"
                  style={{ background: palette.target }}
                />
                <b className="absolute top-1 left-1.5">{id}</b>
              </span>
            ))}
          </div>
        )}
      </div>

      <form
        className="flex flex-col gap-3 overflow-y-auto border-l p-4"
        style={{ borderColor: palette.bodyShade }}
        onSubmit={(e) => e.preventDefault()}
      >
        <h1 className="font-semibold">Scene bench</h1>
        <Choice
          label="Controller"
          value={bench.model}
          options={MODEL_OPTIONS}
          onChange={(next) => patch({ model: next })}
        />
        <Toggle
          label="Static drawing"
          checked={bench.still}
          onChange={(on) => patch({ still: on })}
        />
        <Choice
          label="Paper"
          value={bench.theme}
          options={{ light: "Light", dark: "Dark" }}
          onChange={(theme) => patch({ theme })}
        />
        <Choice
          label="View"
          value={bench.view}
          options={{ live: "Live", guided: "Guided", static: "Static" }}
          onChange={(view) => patch({ view })}
        />
        <Choice<PartId | "">
          label="Requested part"
          value={bench.target ?? ""}
          options={PART_OPTIONS}
          onChange={(id) => patch({ target: id || null })}
        />
        <Choice<PartId | "">
          label="Focus"
          value={bench.focus ?? ""}
          options={PART_OPTIONS}
          onChange={(id) => patch({ focus: id || null })}
        />
        <label className="flex flex-col gap-1">
          Suspects
          <select
            multiple
            size={4}
            className="rounded border bg-transparent px-2 py-1"
            value={bench.suspects}
            onChange={(e) => {
              const chosen = new Set(
                [...e.target.selectedOptions].map((o) => o.value)
              );
              patch({ suspects: PART_IDS.filter((id) => chosen.has(id)) });
            }}
          >
            {PART_IDS.map((id) => (
              <option key={id} value={id}>
                {id}
              </option>
            ))}
          </select>
        </label>
        <Toggle
          label="Interactive"
          checked={bench.interactive}
          onChange={(on) => patch({ interactive: on })}
        />
        <Range
          label="Explode"
          min={0}
          value={bench.explode}
          onChange={(explode) => patch({ explode })}
        />
        <Toggle
          label="Sample verdicts"
          checked={bench.verdicts}
          onChange={(on) => patch({ verdicts: on })}
        />
        <Toggle
          label="Show anchors"
          checked={bench.anchors}
          onChange={(on) => patch({ anchors: on })}
        />
        <Toggle
          label="Use the connected controller"
          checked={bench.realController}
          onChange={(on) => patch({ realController: on })}
        />
        <Toggle
          label="Follow tilt"
          checked={bench.followMotion}
          onChange={(on) => patch({ followMotion: on })}
        />
        {bench.followMotion && (
          <>
            <TiltRange />
            <button
              type="button"
              className="underline"
              onClick={recentreMotion}
            >
              Recentre
            </button>
          </>
        )}
        <hr style={{ borderColor: palette.bodyShade }} />
        <StickRanges />
        <fieldset className="grid grid-cols-2 gap-1">
          <legend className="mb-1">Hold to press</legend>
          {BUTTONS.map((id) => (
            <button
              key={id}
              type="button"
              title={buttonName(id, bench.model)}
              className="rounded border px-2 py-1 text-left"
              style={{ borderColor: palette.bodyShade }}
              onPointerDown={() => applyFrame((f) => setPressed(f, id, true))}
              onPointerUp={() => applyFrame((f) => setPressed(f, id, false))}
              onPointerLeave={() => applyFrame((f) => setPressed(f, id, false))}
            >
              {id}
            </button>
          ))}
        </fieldset>
      </form>
    </main>
  );
};

const Choice = <T extends string>(props: {
  label: string;
  value: T;
  options: Partial<Record<T, string>>;
  onChange: (value: T) => void;
}) => (
  <label className="flex flex-col gap-1">
    {props.label}
    <select
      className="rounded border bg-transparent px-2 py-1"
      value={props.value}
      onChange={(e) => props.onChange(e.target.value as T)}
    >
      {Object.entries(props.options as Record<string, string>).map(
        ([value, text]) => (
          <option key={value} value={value} className="text-black">
            {text}
          </option>
        )
      )}
    </select>
  </label>
);

const Range = (props: {
  label: string;
  min: number;
  value?: number;
  onChange: (value: number) => void;
}) => (
  <label className="flex flex-col">
    {props.label}
    <input
      type="range"
      min={props.min}
      max={1}
      step={0.01}
      defaultValue={props.value === undefined ? 0 : undefined}
      value={props.value}
      onChange={(e) => props.onChange(e.target.valueAsNumber)}
    />
  </label>
);

const Toggle = (props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <label className="flex items-center gap-2">
    <input
      type="checkbox"
      checked={props.checked}
      onChange={(e) => props.onChange(e.target.checked)}
    />
    {props.label}
  </label>
);

const TiltRange = () => (
  <Range
    label="Sideways tilt"
    min={-1}
    onChange={(v) =>
      applyFrame((f) => {
        f.motion.accel = { x: -Math.sin(v), y: Math.cos(v), z: 0 };
      })
    }
  />
);

const StickRanges = () => (
  <>
    {(["left", "right"] as const).map((side) =>
      (["x", "y"] as const).map((axis) => (
        <Range
          key={side + axis}
          label={`${side} stick, ${axis}`}
          min={-1}
          onChange={(v) =>
            applyFrame((f) => {
              f.sticks[side][axis] = v;
            })
          }
        />
      ))
    )}
    {(["l2", "r2"] as const).map((id) => (
      <Range
        key={id}
        label={`${id.toUpperCase()} trigger`}
        min={0}
        onChange={(v) =>
          applyFrame((f) => {
            f.triggers[id] = v;
            setPressed(f, id, v > 0.1);
          })
        }
      />
    ))}
  </>
);

export const Route = createFileRoute("/dev/scene")({
  // A tool for whoever works on the scene, not for visitors.
  beforeLoad: () => {
    if (!import.meta.env.DEV) {
      throw notFound();
    }
  },
  component: SceneBench,
});

const PALETTES: Record<"light" | "dark", ScenePalette> = {
  light: {
    paper: "#f5f1e6",
    ink: "#20262e",
    body: "#fbf8f0",
    bodyShade: "#cfc9b8",
    part: "#ece6d6",
    active: "#e8542a",
    target: "#1769d2",
    verdicts: {
      approved: "#3f9b63",
      intermittent: "#e0a21b",
      "no-response": "#cf3a34",
      "out-of-spec": "#d9722a",
      untested: "#a9a595",
    },
  },
  dark: {
    paper: "#123a6e",
    ink: "#dfeaf8",
    body: "#17457f",
    bodyShade: "#0e2f5a",
    part: "#1d5192",
    active: "#ffb03b",
    target: "#6fe0ff",
    verdicts: {
      approved: "#57c98a",
      intermittent: "#ffd05a",
      "no-response": "#ff6f69",
      "out-of-spec": "#ff9d57",
      untested: "#5d7fa9",
    },
  },
};
