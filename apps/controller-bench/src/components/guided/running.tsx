import type { StickId, TriggerId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import {
  CalloutLabel,
  CalloutLine,
  CalloutLines,
  useCallouts,
} from "@lab/ui/components/manual/callout";
import { DialGauge } from "@lab/ui/components/manual/dial-gauge";
import type { DialGaugeHandle } from "@lab/ui/components/manual/dial-gauge";
import { Notice } from "@lab/ui/components/manual/notice";
import { Stamp, ToneMark } from "@lab/ui/components/manual/stamp";
import { StickPlot } from "@lab/ui/components/manual/stick-plot";
import type { StickPlotHandle } from "@lab/ui/components/manual/stick-plot";
import { TickRuler } from "@lab/ui/components/manual/tick-ruler";
import type { TickRulerHandle } from "@lab/ui/components/manual/tick-ruler";
import { cn } from "cn";
import { useEffect, useRef } from "react";

import { TouchpadPlot } from "@/components/bench/instruments";
import { ConnectionNotice } from "@/components/connection-notice";
import { ControllerDrawing } from "@/components/controller-drawing";
import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Session, Step } from "@/diagnosis/contract";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import {
  PARTS,
  VERDICT_TONES,
  sceneVerdicts,
  stepName,
  stepPart,
} from "@/lib/parts";
import { useTestStore } from "@/stores/test-session";

import { Checklist } from "./checklist";
import { requestFor } from "./request";
import { StepGlyph } from "./step-glyph";

/** Prazo do pedido ou andamento do passo, escrito a cada frame. */
const StepRuler = () => {
  const ruler = useRef<TickRulerHandle>(null);
  useEffect(() => {
    const draw = () => {
      const { session } = useTestStore.getState();
      if (session) {
        ruler.current?.set(session.pulse?.timeLeft ?? session.stepProgress);
      }
    };
    draw();
    return useTestStore.subscribe(draw);
  }, []);
  return <TickRuler ref={ruler} className="h-7 sm:h-9" />;
};

const LAST = 3;

/** Os três pedidos de um botão: atendido, perdido, em curso. */
const Presses = () => {
  const marks = useTestStore((state) => state.marks);
  const waiting = useTestStore((state) => state.session?.waitingRelease);
  return (
    <ol className="flex gap-2 sm:gap-3" aria-label="Pedidos deste botão">
      {Array.from({ length: LAST }, (_, i) => {
        const mark = marks.at(i);
        const current = i === marks.length && !waiting;
        return (
          <li
            key={i}
            className={cn(
              "flex size-14 items-center justify-center border-2 border-rule bg-card sm:size-18",
              current && "bg-signal text-signal-foreground"
            )}
          >
            {mark === undefined ? (
              <span className="type-poster text-4xl sm:text-5xl">{i + 1}</span>
            ) : (
              <ToneMark
                tone={mark ? "ok" : "fault"}
                className="size-9 motion-safe:animate-stamp sm:size-12"
              />
            )}
            <span className="sr-only">
              {mark === undefined
                ? current
                  ? "em curso"
                  : "pendente"
                : mark
                  ? "atendido"
                  : "sem resposta"}
            </span>
          </li>
        );
      })}
    </ol>
  );
};

const LiveStick = ({ stick }: { stick: StickId }) => {
  const plot = useRef<StickPlotHandle>(null);
  useControllerFrame(({ sticks }) =>
    plot.current?.push(sticks[stick].x, sticks[stick].y)
  );
  return <StickPlot ref={plot} label="Curso" className="w-36" />;
};

const LiveTrigger = ({ trigger }: { trigger: TriggerId }) => {
  const gauge = useRef<DialGaugeHandle>(null);
  useControllerFrame(({ triggers }) => gauge.current?.set(triggers[trigger]));
  return (
    <DialGauge
      ref={gauge}
      label="Pressão"
      className="w-52 [&_svg]:max-w-none"
    />
  );
};

const StepInstrument = ({ step }: { step: Step }) => {
  switch (step.kind) {
    case "rest": {
      return null;
    }
    case "button": {
      return (
        <div className="flex flex-wrap items-center gap-x-3 sm:gap-x-5">
          <Presses />
          <ReleaseHint />
        </div>
      );
    }
    case "trigger": {
      return <LiveTrigger trigger={step.trigger} />;
    }
    case "stick": {
      return <LiveStick stick={step.stick} />;
    }
    case "touchpad": {
      return <TouchpadPlot className="w-64" />;
    }
  }
};

/** Linha de apoio: some quando não há o que dizer, sem mexer no layout. */
const ReleaseHint = () => {
  const show = useTestStore(
    ({ session, marks }) =>
      session?.waitingRelease === true && marks.length < LAST
  );
  const held = useControllerStore((state) =>
    Object.values(state.frame.buttons).some(Boolean)
  );
  return (
    <p
      className={cn(
        "type-plate text-base text-signal-ink sm:text-xl",
        !(show && held) && "invisible"
      )}
    >
      Agora solte
    </p>
  );
};

const Paused = () => {
  const pausedBy = useTestStore((state) => state.pausedBy);
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  const run = useTestStore((state) => state.run);
  const reset = useTestStore((state) => state.reset);
  if (!connected) {
    return (
      <ConnectionNotice>
        <p>O teste espera aqui e continua do mesmo item.</p>
      </ConnectionNotice>
    );
  }
  return (
    <Notice
      kind="attention"
      title={pausedBy === "disconnect" ? "O controle voltou" : "Teste pausado"}
      role="status"
      actions={
        <>
          <Button size="lg" onClick={() => run("resume")}>
            Continuar
          </Button>
          <Button size="lg" variant="outline" onClick={reset}>
            Encerrar sem salvar
          </Button>
        </>
      }
    >
      <p>Aperte qualquer botão do controle para continuar de onde parou.</p>
    </Notice>
  );
};

export const Running = ({ session }: { session: Session }) => {
  const stage = useTestStore((state) => state.stage);
  const stamped = useTestStore((state) => state.stamped);
  const pause = useTestStore((state) => state.pause);
  const skip = useTestStore((state) => state.skip);
  const callouts = useCallouts();
  const heading = useRef<HTMLHeadingElement>(null);

  // Tira o foco dos botões da página: nenhuma tecla vinda do controle os aciona.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const step = session.steps[session.index];
  const { verb, target, how } = requestFor(step);
  const partId = stepPart(step);
  const part = PARTS.find(({ id }) =>
    partId === "touch-surface" ? id === "touchpad" : id === partId
  );

  // Peça ainda sem teste fica na cor do desenho, não na de "não testado".
  const testedVerdicts = Object.fromEntries(
    Object.entries(sceneVerdicts(session.results)).filter(
      ([, verdict]) => verdict !== "untested"
    )
  );

  return (
    <main className="flex flex-1 flex-col">
      <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="@container flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-6 lg:border-r lg:border-rule">
          <div className="flex items-center justify-between gap-3">
            <p className="text-base">
              Item <b className="type-reading">{session.index + 1}</b> de{" "}
              <b className="type-reading">{session.steps.length}</b>
            </p>
            {stage === "running" ? (
              <div className="flex gap-2">
                <Button variant="outline" size="lg" onClick={skip}>
                  Pular
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => pause("user")}
                >
                  Pausar
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-3">
            <h1
              ref={heading}
              tabIndex={-1}
              aria-live="assertive"
              className="outline-none"
            >
              <span className="flex items-center gap-4 type-plate text-[clamp(1.25rem,5.5cqw,2.25rem)]">
                {verb}
                <StepGlyph
                  step={step}
                  className="size-[clamp(2.75rem,12cqw,5rem)] stroke-3 text-signal"
                />
              </span>
              <span
                className={cn(
                  "mt-2 block type-poster",
                  // Nome longo ocupa duas linhas: menor, para caber na tela.
                  target.length > 10
                    ? "text-[clamp(3.25rem,17cqw,8.5rem)]"
                    : "text-[clamp(4rem,23cqw,11rem)]"
                )}
              >
                {target}
              </span>
            </h1>
            <p className="max-w-prose text-lg leading-snug sm:text-xl">{how}</p>
          </div>

          {stage === "running" ? (
            <div key={session.index} className="flex flex-col gap-4">
              <StepInstrument step={step} />
              <StepRuler />
            </div>
          ) : (
            <Paused />
          )}
        </section>

        <div
          ref={callouts.stageRef}
          className="relative flex min-h-80 flex-col paper-grid max-lg:order-first max-lg:border-b max-lg:border-rule max-sm:min-h-[28svh] sm:max-lg:min-h-[34svh]"
        >
          <div ref={callouts.drawingRef} className="relative min-h-0 flex-1">
            <ControllerDrawing
              view="guided"
              target={partId}
              verdicts={testedVerdicts}
              onAnchors={callouts.update}
              // A câmera chega perto e corta a empunhadura: a borda some aos poucos.
              className="mask-b-from-85%"
            />
          </div>
          <div className="flex h-14 items-start justify-center max-sm:hidden">
            {part ? (
              <CalloutLabel
                id={partId ?? ""}
                side="bottom"
                position={part.position}
                active
                className="text-base"
              >
                {stepName(step)}
              </CalloutLabel>
            ) : null}
          </div>
          <CalloutLines api={callouts}>
            {partId ? (
              <CalloutLine key={partId} id={partId} side="bottom" active />
            ) : null}
          </CalloutLines>
          {stamped ? (
            <Stamp
              key={stamped.count}
              hit
              size="lg"
              tone={VERDICT_TONES[stamped.verdict]}
              detail={stepName(stamped.step)}
              className="absolute bottom-20 left-6 max-sm:bottom-4 max-sm:left-3 max-sm:origin-bottom-left max-sm:scale-60"
            >
              {VERDICT_LABELS[stamped.verdict]}
            </Stamp>
          ) : null}
        </div>
      </div>
      <Checklist session={session} />
    </main>
  );
};
