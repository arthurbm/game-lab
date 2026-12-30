import type { StickId, TriggerId } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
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
import { ButtonGlyph } from "@/components/button-glyph";
import { ConnectionNotice } from "@/components/connection-notice";
import { LiveSourceTag } from "@/components/source-tag";
import type { Session, Step } from "@/diagnosis/contract";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { useIsSimulated } from "@/hooks/use-is-simulated";
import { decimalMark } from "@/lib/format";
import { VERDICT_TONES, stepName, verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { hasModel } from "@/scene/models";
import { sameController, useTestStore } from "@/stores/test-session";

import { Checklist } from "./checklist";
import { DrawingFigure, PanelFigure } from "./figure";
import { demonstrationOf, requestFor } from "./request";

/** The request's deadline or the step's progress, written on every frame. */
export const StepRuler = () => {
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

const requestStatus = (mark: boolean | undefined, current: boolean) => {
  if (mark === undefined) {
    return current
      ? m.bench_guided_request_current()
      : m.bench_guided_request_pending();
  }
  return mark
    ? m.bench_guided_request_answered()
    : m.bench_guided_request_missed();
};

/** A button's three requests: answered, missed, in progress. */
export const Presses = () => {
  const marks = useTestStore((state) => state.marks);
  const waiting = useTestStore((state) => state.session?.waitingRelease);
  return (
    <ol className="flex gap-2 sm:gap-3" aria-label={m.bench_guided_requests()}>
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
            <span className="sr-only">{requestStatus(mark, current)}</span>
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
  return (
    <StickPlot
      ref={plot}
      label={m.bench_guided_range()}
      decimalMark={decimalMark()}
      className="w-36"
    />
  );
};

const LiveTrigger = ({ trigger }: { trigger: TriggerId }) => {
  const gauge = useRef<DialGaugeHandle>(null);
  useControllerFrame(({ triggers }) => gauge.current?.set(triggers[trigger]));
  return (
    <DialGauge
      ref={gauge}
      label={m.bench_guided_pressure()}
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
    default: {
      return step satisfies never;
    }
  }
};

/** A supporting line: it hides when there is nothing to say, without moving the layout. */
export const ReleaseHint = () => {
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
      {m.bench_guided_let_go()}
    </p>
  );
};

export const Paused = () => {
  const pausedBy = useTestStore((state) => state.pausedBy);
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  const simulated = useIsSimulated();
  const tested = useTestStore((state) => state.info);
  const changed = useControllerStore(
    ({ connection }) =>
      connection.status === "connected" &&
      !sameController(tested, connection.info)
  );
  const run = useTestStore((state) => state.run);
  const reset = useTestStore((state) => state.reset);
  if (!connected) {
    return (
      <ConnectionNotice>
        <p>{m.bench_guided_waiting()}</p>
      </ConnectionNotice>
    );
  }
  return (
    <Notice
      kind="attention"
      title={
        pausedBy === "disconnect" && !changed
          ? m.bench_guided_reconnected()
          : m.bench_guided_paused()
      }
      aria-live="polite"
      actions={
        <>
          <Button size="lg" onClick={() => run("resume")}>
            {changed ? m.bench_guided_start_over() : m.bench_guided_resume()}
          </Button>
          <Button size="lg" variant="outline" onClick={reset}>
            {m.bench_guided_discard()}
          </Button>
        </>
      }
    >
      {changed ? <p>{m.bench_guided_changed()}</p> : null}
      {changed ? null : (
        <p>
          {simulated ? m.press_sim_paused_text() : m.bench_guided_resume_how()}
        </p>
      )}
    </Notice>
  );
};

/** What the screen reads from the session. None of it changes on every frame. */
export type SessionView = Pick<Session, "index" | "results" | "steps">;

export const Running = ({ session }: { session: SessionView }) => {
  const stage = useTestStore((state) => state.stage);
  const stamped = useTestStore((state) => state.stamped);
  const pause = useTestStore((state) => state.pause);
  const skip = useTestStore((state) => state.skip);
  const model = useTestStore((state) => state.info?.model ?? "dualshock4");
  const heading = useRef<HTMLHeadingElement>(null);

  // Takes focus off the page's buttons: no key coming from the controller presses them.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const step = session.steps[session.index];
  const { verb, target, how } = requestFor(step, model);
  const simulated = useIsSimulated();

  return (
    <main className="flex flex-1 flex-col">
      <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="@container flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-6 lg:border-r lg:border-rule">
          <div className="flex items-center justify-between gap-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
              {m.bench_guided_item({
                index: session.index + 1,
                total: session.steps.length,
              })}
              <LiveSourceTag />
            </p>
            {stage === "running" ? (
              <div className="flex gap-2">
                <Button variant="outline" size="lg" onClick={skip}>
                  {m.bench_guided_skip()}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => pause("user")}
                >
                  {m.bench_guided_pause()}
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
                {step.kind === "button" ? (
                  <ButtonGlyph
                    button={step.button}
                    model={model}
                    className="size-[clamp(2.75rem,12cqw,5rem)] stroke-3 text-signal"
                  />
                ) : null}
              </span>
              <span
                className={cn(
                  "mt-2 block type-poster",
                  // A long name takes two lines: smaller, to fit on the screen.
                  target.length > 10
                    ? "text-[clamp(3.25rem,17cqw,8.5rem)]"
                    : "text-[clamp(4rem,23cqw,11rem)]"
                )}
              >
                {target}
              </span>
            </h1>
            <p className="max-w-prose text-lg leading-snug sm:text-xl">
              {simulated ? demonstrationOf(step, model) : how}
            </p>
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
          className={cn(
            "relative flex min-h-80 flex-col paper-grid max-lg:border-rule max-sm:min-h-[28svh] sm:max-lg:min-h-[34svh]",
            // The panel is tall: on narrow screens the request comes first.
            hasModel(model)
              ? "max-lg:order-first max-lg:border-b"
              : "max-lg:border-t"
          )}
        >
          {hasModel(model) ? (
            <DrawingFigure
              step={step}
              results={session.results}
              model={model}
            />
          ) : (
            <PanelFigure results={session.results} step={step} model={model} />
          )}
          {stamped ? (
            <Stamp
              key={stamped.count}
              hit
              size="lg"
              tone={VERDICT_TONES[stamped.verdict]}
              detail={stepName(stamped.step, model)}
              className="absolute bottom-20 left-6 max-sm:bottom-4 max-sm:left-3 max-sm:origin-bottom-left max-sm:scale-60"
            >
              {verdictName(stamped.verdict)}
            </Stamp>
          ) : null}
        </div>
      </div>
      <Checklist session={session} model={model} />
    </main>
  );
};
