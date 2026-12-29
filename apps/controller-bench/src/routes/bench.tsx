import { emptyFrame } from "@lab/controller/contract";
import type { ButtonId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { Button, buttonVariants } from "@lab/ui/components/button";
import {
  CalloutLabel,
  CalloutLine,
  CalloutLines,
  useCallouts,
} from "@lab/ui/components/manual/callout";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { Slider } from "@lab/ui/components/slider";
import { Switch } from "@lab/ui/components/switch";
import { Link, createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect, useState } from "react";

import {
  Instrument,
  MotionInstrument,
  SticksInstrument,
  TouchpadPlot,
  TriggersInstrument,
} from "@/components/bench/instruments";
import { PartLabel, PartLine, PartRow } from "@/components/bench/part-callout";
import { ConnectionNotice } from "@/components/connection-notice";
import { ControllerDrawing } from "@/components/controller-drawing";
import { ControllerTitleBlock } from "@/components/controller-title-block";
import { PARTS } from "@/lib/parts";
import type { Part } from "@/lib/parts";
import type { Anchors } from "@/scene/contract";
import { useUiStore } from "@/stores/ui";

/** Sob demanda: o módulo carrega o Three.js, que não vai para o servidor. */
const recentre = () =>
  import("@/scene/controller-scene").then((module) => module.recentreMotion());

const Bench = () => {
  const [explode, setExplode] = useState(0);
  const [baseline, setBaseline] = useState<Record<ButtonId, number>>(
    () => emptyFrame().presses
  );
  const [epoch, setEpoch] = useState(0);
  const connection = useControllerStore((state) => state.connection);
  const { followMotion, setFollowMotion } = useUiStore();
  const callouts = useCallouts();
  const single = useCallouts();
  const last = useLastPressed();

  const info = connection.status === "connected" ? connection.info : null;
  const updateAnchors = (anchors: Anchors) => {
    callouts.update(anchors);
    single.update(anchors);
  };
  const clear = () => {
    setBaseline(useControllerStore.getState().frame.presses);
    setEpoch((n) => n + 1);
  };

  return (
    <main className="flex flex-1 flex-col">
      <h1 className="sr-only">Bancada: leitura ao vivo do controle</h1>
      <ConnectionNotice className="m-3 sm:m-4" />

      <div
        ref={single.stageRef}
        className="relative flex flex-1 flex-col border-b border-rule paper-grid"
      >
        <div
          ref={callouts.stageRef}
          className="relative grid flex-1 grid-cols-1 lg:min-h-[29rem] lg:grid-cols-[13.5rem_minmax(0,1fr)_13.5rem] xl:grid-cols-[15rem_minmax(0,1fr)_15rem] 2xl:grid-cols-[18rem_minmax(0,1fr)_18rem]"
        >
          <div className="hidden flex-col justify-between gap-1 py-5 pl-4 lg:flex">
            {bySide("left").map((part) => (
              <PartLabel
                key={part.id}
                part={part}
                baseline={baseline[part.button]}
              />
            ))}
          </div>
          <div className="flex min-w-0 flex-col items-center lg:py-5">
            <PartLabel
              part={TOP}
              baseline={baseline[TOP.button]}
              className="z-10 hidden w-44 lg:flex"
            />
            <div
              ref={(el) => {
                callouts.drawingRef.current = el;
                single.drawingRef.current = el;
              }}
              className="relative h-[42svh] min-h-64 w-full lg:h-auto lg:flex-1"
            >
              <ControllerDrawing
                view="live"
                explode={explode}
                followMotion={followMotion}
                onAnchors={updateAnchors}
              />
            </div>
            <PartLabel
              part={BOTTOM}
              baseline={baseline[BOTTOM.button]}
              className="z-10 hidden w-44 lg:flex"
            />
          </div>
          <div className="hidden flex-col justify-between gap-1 py-5 pr-4 lg:flex">
            {bySide("right").map((part) => (
              <PartLabel
                key={part.id}
                part={part}
                baseline={baseline[part.button]}
              />
            ))}
          </div>
          <CalloutLines api={callouts} className="hidden lg:block">
            {PARTS.map((part) => (
              <PartLine key={part.id} part={part} />
            ))}
          </CalloutLines>
        </div>

        <div className="px-3 pb-3 lg:hidden">
          {last ? (
            <CalloutLabel
              id={last.id}
              side="bottom"
              position={last.position}
              className="mx-auto w-fit text-base"
              reading="último acionado"
            >
              {last.name}
            </CalloutLabel>
          ) : (
            <p className="text-center text-base text-muted-foreground">
              Aperte qualquer botão do controle.
            </p>
          )}
        </div>
        <CalloutLines api={single} className="lg:hidden">
          {last ? (
            <CalloutLine key={last.id} id={last.id} side="bottom" active />
          ) : null}
        </CalloutLines>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-rule px-3 py-3 sm:px-4">
        <FigureCaption figure="1" className="w-full sm:w-auto">
          Vista geral e leitura de cada peça
        </FigureCaption>
        <div className="flex min-w-56 flex-1 items-center gap-3 sm:max-w-80">
          <span id="explode-label" className="text-sm whitespace-nowrap">
            Vista explodida
          </span>
          <Slider
            aria-labelledby="explode-label"
            value={[explode]}
            max={1}
            step={0.01}
            onValueChange={(value) =>
              setExplode(Array.isArray(value) ? value[0] : value)
            }
          />
        </div>
        <div className="flex items-center gap-3">
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <Switch checked={followMotion} onCheckedChange={setFollowMotion} />
            Seguir a inclinação
          </label>
          {followMotion ? (
            <Button variant="outline" onClick={recentre}>
              Recentrar
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2 sm:ml-auto">
          <Button variant="outline" size="lg" onClick={clear}>
            Zerar leituras
          </Button>
          <Link to="/test" className={cn(buttonVariants({ size: "lg" }))}>
            Fazer o teste guiado
          </Link>
        </div>
      </div>

      <ul className="grid grid-cols-2 gap-px border-b border-rule bg-border sm:grid-cols-3 lg:hidden">
        {PARTS.map((part) => (
          <PartRow key={part.id} part={part} baseline={baseline[part.button]} />
        ))}
      </ul>

      <div className="grid gap-px bg-rule sm:grid-cols-2 xl:grid-cols-[1.25fr_1.25fr_1fr_1.15fr_1.2fr]">
        <Instrument figure="2" title="Curso dos analógicos">
          <SticksInstrument epoch={epoch} />
        </Instrument>
        <Instrument figure="3" title="Pressão dos gatilhos">
          <TriggersInstrument epoch={epoch} />
        </Instrument>
        <Instrument figure="4" title="Touchpad">
          <TouchpadPlot />
        </Instrument>
        <Instrument figure="5" title="Movimento">
          <MotionInstrument />
        </Instrument>
        <div className="flex flex-col justify-end bg-background p-3 sm:col-span-2 xl:col-span-1 xl:p-0">
          <ControllerTitleBlock info={info} className="h-full xl:border-0" />
        </div>
      </div>
    </main>
  );
};

export const Route = createFileRoute("/bench")({ component: Bench });

const bySide = (side: Part["side"]) => PARTS.filter((p) => p.side === side);
const [TOP] = bySide("top");
const [BOTTOM] = bySide("bottom");

/** Última peça que desceu, para a chamada única das telas estreitas. */
const useLastPressed = () => {
  const [last, setLast] = useState<Part | null>(null);
  useEffect(
    () =>
      useControllerStore.subscribe(({ frame }, { frame: before }) => {
        if (frame === before) {
          return;
        }
        for (const part of PARTS) {
          if (frame.buttons[part.button] && !before.buttons[part.button]) {
            setLast(part);
          }
        }
      }),
    []
  );
  return last;
};
