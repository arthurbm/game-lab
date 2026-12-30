import { useSourceStore } from "@lab/controller/browser-manager";
import { FULL_DUALSHOCK4, emptyFrame } from "@lab/controller/contract";
import type { ButtonId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { Button, buttonVariants } from "@lab/ui/components/button";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { Slider } from "@lab/ui/components/slider";
import { Switch } from "@lab/ui/components/switch";
import { Link, createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import { useState } from "react";

import {
  Instrument,
  MotionInstrument,
  SticksInstrument,
  TouchpadPlot,
  TriggersInstrument,
} from "@/components/bench/instruments";
import { DrawingStage, PanelStage } from "@/components/bench/stages";
import { ConnectionNotice } from "@/components/connection-notice";
import { ControllerTitleBlock } from "@/components/controller-title-block";
import { SourceNote } from "@/components/source-note";
import { useLastController } from "@/hooks/use-last-controller";
import { pageHead } from "@/lib/page-head";
import { m } from "@/paraglide/messages.js";
import { hasModel } from "@/scene/models";
import { useUiStore } from "@/stores/ui";

/** On demand: the module loads Three.js, which does not go to the server. */
const recenter = async () => {
  const { recentreMotion } = await import("@/scene/controller-scene");
  recentreMotion();
};

const DrawingControls = ({
  explode,
  onExplode,
  motion,
}: {
  explode: number;
  onExplode: (value: number) => void;
  motion: boolean;
}) => {
  const { followMotion, setFollowMotion } = useUiStore();
  return (
    <>
      <div className="flex min-w-56 flex-1 items-center gap-3 sm:max-w-80">
        <span id="explode-label" className="text-sm whitespace-nowrap">
          {m.bench_exploded_view()}
        </span>
        <Slider
          aria-labelledby="explode-label"
          value={[explode]}
          max={1}
          step={0.01}
          onValueChange={(value) =>
            onExplode(Array.isArray(value) ? value[0] : value)
          }
        />
      </div>
      {motion ? (
        <div className="flex items-center gap-3">
          <label
            htmlFor="follow-motion"
            className="flex min-h-9 items-center gap-2 text-sm"
          >
            <Switch
              id="follow-motion"
              checked={followMotion}
              onCheckedChange={setFollowMotion}
            />
            {m.bench_follow_tilt()}
          </label>
          {followMotion ? (
            <Button variant="outline" onClick={recenter}>
              {m.bench_recenter()}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
};

const Bench = () => {
  const [explode, setExplode] = useState(0);
  const [baseline, setBaseline] = useState<Record<ButtonId, number>>(
    () => emptyFrame().presses
  );
  const [epoch, setEpoch] = useState(0);
  const connection = useControllerStore((state) => state.connection);
  const followMotion = useUiStore((state) => state.followMotion);
  const last = useLastController();

  const info = connection.status === "connected" ? connection.info : null;
  const model = last?.model ?? "dualshock4";
  const capabilities = last?.capabilities ?? FULL_DUALSHOCK4;
  const drawn = !last || hasModel(model);
  // Counts belong to one controller: another one starts from zero.
  const simulation = useSourceStore((state) => state.fault);
  const subject = `${info?.source}:${info?.name}:${simulation}`;
  const [counted, setCounted] = useState(subject);
  if (info && counted !== subject) {
    setCounted(subject);
    setBaseline(emptyFrame().presses);
    setEpoch((n) => n + 1);
  }
  const clear = () => {
    setBaseline(useControllerStore.getState().frame.presses);
    setEpoch((n) => n + 1);
  };

  const instruments = [
    {
      content: <SticksInstrument key={epoch} sticks={capabilities.sticks} />,
      title: m.bench_sticks(),
    },
    capabilities.analogTriggers && {
      content: <TriggersInstrument key={epoch} model={model} />,
      title: m.bench_triggers(),
    },
    capabilities.touchpad && {
      content: <TouchpadPlot />,
      title: m.bench_touchpad(),
    },
    capabilities.motion && {
      content: <MotionInstrument />,
      title: m.bench_motion(),
    },
  ].filter((instrument) => instrument !== false);

  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">{m.bench_heading()}</h1>
      <ConnectionNotice className="m-3 sm:m-4" />
      <SourceNote className="border-b" />

      {drawn ? (
        <DrawingStage
          model={model}
          capabilities={capabilities}
          baseline={baseline}
          explode={explode}
          followMotion={followMotion && capabilities.motion}
        />
      ) : (
        <PanelStage info={last} baseline={baseline} />
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-rule px-3 py-3 sm:px-4">
        <FigureCaption figure="1" className="w-full sm:w-auto">
          {drawn ? m.bench_figure_overview() : m.bench_figure_buttons()}
        </FigureCaption>
        {drawn ? (
          <DrawingControls
            explode={explode}
            onExplode={setExplode}
            motion={capabilities.motion}
          />
        ) : null}
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button variant="outline" size="lg" onClick={clear}>
            {m.bench_reset()}
          </Button>
          <Link to="/test" className={cn(buttonVariants({ size: "lg" }))}>
            {m.bench_start_test()}
          </Link>
        </div>
      </div>

      <div className="order-2 grid gap-px bg-rule sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
        {instruments.map(({ title, content }, i) => (
          <Instrument key={title} figure={`${i + 2}`} title={title}>
            {content}
          </Instrument>
        ))}
        <div
          className={cn(
            "flex flex-col justify-end bg-background p-3 xl:p-0",
            // Fills the row when the instruments above it come in pairs.
            instruments.length % 2 === 0 && "sm:col-span-2 xl:col-span-1"
          )}
        >
          <ControllerTitleBlock info={info} className="h-full xl:border-0" />
        </div>
      </div>
    </main>
  );
};

export const Route = createFileRoute("/bench")({
  component: Bench,
  head: () =>
    pageHead({
      description: m.bench_meta_description(),
      path: "/bench",
      title: m.bench_meta_title(),
    }),
});
