import { SIMULATED_FAULTS } from "@lab/controller/sources/faults";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { useMemo } from "react";

import { ConnectionNotice } from "@/components/connection-notice";
import { SourceNote } from "@/components/source-note";
import { stepsFor } from "@/diagnosis/steps";
import { useConnectionActions } from "@/hooks/use-connection-actions";
import { useHydrated } from "@/hooks/use-hydrated";
import { m } from "@/paraglide/messages.js";
import { OPERATIONS } from "@/press/operations";
import { samplePlate } from "@/press/sample";
import { useTestStore } from "@/stores/test-session";

import { Engraving } from "./sheet";

const FAULTS: Record<SimulatedFault, () => string> = {
  "bouncing-button": m.press_fault_bouncing_button,
  "dead-ps-button": m.press_fault_dead_ps_button,
  none: m.press_fault_none,
  "stick-drift": m.press_fault_stick_drift,
  "sticky-trigger": m.press_fault_sticky_trigger,
};

const Simulations = () => {
  const { simulate } = useConnectionActions();
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-plate text-lg">{m.press_simulate_title()}</h2>
      <p className="max-w-prose text-base">{m.press_simulate_text()}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {SIMULATED_FAULTS.map((fault) => (
          <Button
            key={fault}
            variant="outline"
            size="lg"
            onClick={() => simulate(fault)}
          >
            {FAULTS[fault]()}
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
  const plate = useMemo(() => samplePlate(), []);
  return (
    <Engraving
      plate={plate}
      label={m.press_sample_caption()}
      text={{ date: "", serial: m.press_sample_serial() }}
      className="block w-full drop-shadow-lg"
    />
  );
};

export const PressIdle = () => {
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  const armed = useTestStore((state) => state.stage === "armed");
  const run = useTestStore((state) => state.run);
  // Heavy to send as HTML, and only a picture: the browser draws it.
  const hydrated = useHydrated();
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="@container flex min-w-0 flex-col gap-6 p-4 sm:p-8 lg:border-r lg:border-rule">
        <div>
          <p className="type-plate text-base">{m.press_heading()}</p>
          <h1 className="mt-2 type-poster text-[clamp(3.25rem,16cqw,7.5rem)] text-balance">
            {armed ? m.press_let_go() : m.press_start_title()}
          </h1>
        </div>
        <div className="flex max-w-prose flex-col gap-3 text-lg leading-relaxed">
          <p>{m.press_intro()}</p>
          <p>{m.press_intro_pace()}</p>
        </div>
        {connected ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p className="type-plate text-xl">{m.press_start_how()}</p>
              <Button variant="outline" size="lg" onClick={() => run("start")}>
                {m.press_start_mouse()}
              </Button>
            </div>
            <SourceNote className="border" />
          </>
        ) : (
          <>
            <ConnectionNotice />
            <Simulations />
          </>
        )}
        <Plan />
      </section>
      <figure className="flex flex-col items-center justify-start gap-3 bg-secondary p-4 max-lg:border-t max-lg:border-rule sm:p-8">
        <div className="aspect-1000/1300 w-full max-w-160">
          {hydrated ? <Sample /> : null}
        </div>
        <figcaption>
          <FigureCaption figure="1">{m.press_sample_caption()}</FigureCaption>
        </figcaption>
      </figure>
    </main>
  );
};
