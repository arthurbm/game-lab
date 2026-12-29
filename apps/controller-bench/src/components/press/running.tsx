import type { ControllerInfo } from "@lab/controller/contract";
import { Button } from "@lab/ui/components/button";
import { cn } from "cn";
import { useEffect, useMemo, useRef } from "react";

import { ButtonGlyph } from "@/components/button-glyph";
import { requestFor } from "@/components/guided/request";
import {
  Paused,
  Presses,
  ReleaseHint,
  StepRuler,
} from "@/components/guided/running";
import type { SessionView } from "@/components/guided/running";
import { LiveSourceTag } from "@/components/source-tag";
import { stepName, verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { OPERATIONS, operationOf } from "@/press/operations";
import { plateOf } from "@/press/plate";
import { useTestStore } from "@/stores/test-session";

import { OperationList } from "./operation-list";
import { PressView } from "./press-view";

/** For screen readers: what just ended and what comes now. */
const Progress = ({
  session,
  info,
}: {
  session: SessionView;
  info: ControllerInfo;
}) => {
  const stamped = useTestStore((state) => state.stamped);
  const step = session.steps[session.index];
  return (
    <p aria-live="polite" className="sr-only">
      {stamped && stamped.step.kind !== "rest"
        ? `${m.press_progress_last({
            item: stepName(stamped.step, info.model),
            verdict: verdictName(stamped.verdict),
          })} `
        : null}
      {m.press_progress({
        index: session.index + 1,
        item: stepName(step, info.model),
        operation: operationOf(step).title(),
        total: session.steps.length,
      })}
    </p>
  );
};

const Controls = () => {
  const pause = useTestStore((state) => state.pause);
  const skip = useTestStore((state) => state.skip);
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="lg" onClick={skip}>
        {m.bench_guided_skip()}
      </Button>
      <Button variant="outline" size="lg" onClick={() => pause("user")}>
        {m.bench_guided_pause()}
      </Button>
    </div>
  );
};

export const PressRunning = ({
  session,
  info,
}: {
  session: SessionView;
  info: ControllerInfo;
}) => {
  const running = useTestStore((state) => state.stage === "running");
  const marks = useTestStore((state) => state.marks);
  const heading = useRef<HTMLHeadingElement>(null);
  // Takes focus off the page's buttons: no key coming from the controller presses them.
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);

  const { index, results, steps } = session;
  const step = steps[index];
  const operation = operationOf(step);
  const { how, target, verb } = requestFor(step, info.model);
  const plate = useMemo(
    () =>
      plateOf({
        controller: info,
        marks:
          step.kind === "button"
            ? { answers: marks, button: step.button }
            : undefined,
        pending: steps.slice(index),
        results,
      }),
    [index, info, marks, results, step, steps]
  );

  return (
    <main className="flex flex-1 flex-col">
      <Progress session={session} info={info} />
      <div className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="@container flex min-w-0 flex-col justify-between gap-5 p-4 sm:p-6 lg:border-r lg:border-rule">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
              {m.press_operation({
                index: OPERATIONS.indexOf(operation) + 1,
                total: OPERATIONS.length,
              })}
              <LiveSourceTag />
            </p>
            {running ? <Controls /> : null}
          </div>

          <div className="flex flex-col gap-3">
            <h1
              ref={heading}
              tabIndex={-1}
              className="type-poster text-[clamp(2.75rem,14cqw,6.5rem)] text-balance outline-none"
            >
              {operation.title()}
            </h1>
            <p className="max-w-prose text-lg leading-snug">
              {operation.effect()}
            </p>
          </div>

          <div className="flex flex-col gap-3 border-t-2 border-rule pt-4">
            <p className="flex flex-wrap items-center gap-x-3 type-plate text-[clamp(1.25rem,5.5cqw,2rem)]">
              <span>{verb}:</span>
              {step.kind === "button" ? (
                <ButtonGlyph
                  button={step.button}
                  model={info.model}
                  className="size-[1.4em] stroke-3 text-signal-ink"
                />
              ) : null}
              <span>{target}</span>
            </p>
            <p className="max-w-prose text-lg leading-snug">
              {/* The guided test speaks of a needle, and here there is none. */}
              {step.kind === "trigger" ? m.press_pressure_how() : how}
            </p>
            {running ? (
              <div key={index} className="flex flex-col gap-4">
                {step.kind === "button" ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <Presses />
                    <ReleaseHint />
                  </div>
                ) : null}
                <StepRuler />
              </div>
            ) : (
              <Paused />
            )}
          </div>
        </section>

        <div
          className={cn(
            "relative min-h-[40svh] overflow-hidden bg-secondary max-sm:min-h-[30svh]",
            "max-lg:order-first max-lg:border-b max-lg:border-rule"
          )}
        >
          <PressView
            step={step}
            plate={plate}
            className="absolute inset-0 size-full"
          />
        </div>
      </div>
      <OperationList session={session} capabilities={info.capabilities} />
    </main>
  );
};
