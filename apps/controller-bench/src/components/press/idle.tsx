import { rememberModel, useSourceStore } from "@lab/controller/browser-manager";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { useId, useMemo, useState } from "react";

import { ConnectionNotice } from "@/components/connection-notice";
import { ControllerPicker } from "@/components/controller-picker";
import { SourceNote } from "@/components/source-note";
import { stepsFor } from "@/diagnosis/steps";
import { useConnectionActions } from "@/hooks/use-connection-actions";
import { useDemonstration } from "@/hooks/use-demonstration";
import { useHydrated } from "@/hooks/use-hydrated";
import { useIsSimulated } from "@/hooks/use-is-simulated";
import { faultName, faultsOf, keepFault } from "@/lib/fault-name";
import { m } from "@/paraglide/messages.js";
import { OPERATIONS } from "@/press/operations";
import { samplePlate } from "@/press/sample";
import { useTestStore } from "@/stores/test-session";

import { Engraving } from "./sheet";

/** Which controller the sample shows and the demonstrations use. */
const useModel = () => useSourceStore((state) => state.model);

const Simulations = () => {
  const demonstrate = useDemonstration();
  const model = useModel();
  const { simulate, simulation } = useConnectionActions();
  return (
    <section className="flex flex-col gap-3">
      <h2 className="type-plate text-lg">{m.press_simulate_title()}</h2>
      <p className="max-w-prose text-base">{m.press_simulate_text()}</p>
      <ControllerPicker
        name="press-model"
        legend={m.shell_simulated_controller()}
        value={model}
        onPick={(next) => {
          rememberModel(next);
          if (simulation) {
            simulate(keepFault(simulation.fault, next), next);
          }
        }}
        className="w-full max-w-2xl grid-cols-5 border-2 border-rule"
      />
      <div className="flex flex-wrap gap-2">
        {faultsOf(model).map((fault) => (
          <Button
            key={fault}
            variant="outline"
            size="lg"
            onClick={() => demonstrate(fault, model)}
          >
            {faultName(fault, model)}
          </Button>
        ))}
      </div>
    </section>
  );
};

/** The five operations, and which ones this reading does not reach. */
const Plan = () => {
  const capabilities = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info.capabilities : undefined
  );
  const kinds = capabilities && stepsFor(capabilities).map(({ kind }) => kind);
  return (
    <section>
      <h2 className="type-plate text-lg">{m.press_plan_title()}</h2>
      <ol className="mt-2 border-t border-rule">
        {OPERATIONS.map(({ effect, kind, title }, i) => (
          <li key={kind} className="flex gap-3 border-b border-border py-2">
            <span className="type-reading">{i + 1}</span>
            <p className="min-w-0">
              <strong className="font-semibold">{title()}.</strong>{" "}
              {!kinds || kinds.includes(kind)
                ? effect()
                : m.press_plan_unreadable()}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
};

const Sample = () => {
  const model = useModel();
  const plate = useMemo(() => samplePlate(model), [model]);
  return (
    <Engraving
      plate={plate}
      label={m.press_sample_caption()}
      text={{ date: "", serial: m.press_sample_serial() }}
      className="block w-full drop-shadow-lg"
    />
  );
};

/** With the visitor's own controller there, the press waits only for them. */
const OwnController = () => {
  const run = useTestStore((state) => state.run);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="type-plate text-xl">{m.press_start_how()}</p>
        <Button
          variant="outline"
          size="lg"
          onClick={() => run("start")}
          className="h-11"
        >
          {m.press_start_mouse()}
        </Button>
      </div>
      <SourceNote className="border" />
    </>
  );
};

/** The fault that shows best on paper. */
const FIRST_FAULT = "stick-drift";

const Actions = () => {
  const demonstrate = useDemonstration();
  const { stopSimulating } = useConnectionActions();
  const simulated = useIsSimulated();
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  const [connecting, setConnecting] = useState(false);
  const instructions = useId();
  const ready = connected && !simulated;
  return (
    <div className="flex flex-col gap-4">
      {ready ? <OwnController /> : null}
      <div className="flex gap-2 max-sm:flex-col">
        <Button
          size="lg"
          variant={ready ? "outline" : "default"}
          onClick={() => demonstrate(FIRST_FAULT)}
          className="h-11 px-4 text-base"
        >
          {m.press_demo_start()}
        </Button>
        {ready ? null : (
          <Button
            size="lg"
            variant="outline"
            aria-expanded={connecting}
            aria-controls={instructions}
            onClick={() => {
              setConnecting(!connecting);
              if (simulated) {
                stopSimulating?.();
              }
            }}
            className="h-11 px-4 text-base"
          >
            {m.press_demo_use_mine()}
          </Button>
        )}
      </div>
      <div id={instructions} hidden={!connecting || ready}>
        <ConnectionNotice offerSimulation={false} />
      </div>
    </div>
  );
};

const Title = () => {
  const armed = useTestStore((state) => state.stage === "armed");
  return (
    <div>
      <p className="type-plate text-base">{m.press_heading()}</p>
      <h1 className="mt-1 type-poster text-[clamp(2.75rem,14cqw,7rem)] text-balance">
        {armed ? m.press_let_go() : m.press_start_title()}
      </h1>
    </div>
  );
};

/** On a phone the print comes right under the title, before any reading. */
export const PressIdle = () => {
  // Heavy to send as HTML, and only a picture: the browser draws it.
  const hydrated = useHydrated();
  return (
    <main className="flex flex-1 flex-col">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <div className="@container p-4 pb-0 sm:p-8 sm:pb-0">
          <Title />
        </div>
        <figure className="flex flex-col items-center justify-center gap-2 p-4 max-lg:pb-0 sm:p-8 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:border-l lg:border-rule lg:bg-secondary">
          <div className="aspect-1000/1300 w-[min(100%,calc((100svh-29rem)/1.3))] min-w-52 lg:w-[min(100%,calc((100svh-13rem)/1.3))] lg:min-w-96">
            {hydrated ? <Sample /> : null}
          </div>
          <figcaption>
            <FigureCaption figure="1">{m.press_sample_caption()}</FigureCaption>
          </figcaption>
        </figure>
        <div className="flex flex-col gap-4 p-4 sm:p-8">
          <p className="max-w-prose text-lg leading-snug">
            {m.press_intro_short()}
          </p>
          <Actions />
          <div className="mt-4 border-t border-border pt-5">
            <Simulations />
          </div>
        </div>
      </div>
      <div className="grid gap-8 border-t border-rule p-4 sm:p-8 lg:grid-cols-2">
        <div className="flex max-w-prose flex-col gap-3 text-lg leading-relaxed">
          <p>{m.press_intro()}</p>
          <p>{m.press_intro_pace()}</p>
        </div>
        <Plan />
      </div>
    </main>
  );
};
