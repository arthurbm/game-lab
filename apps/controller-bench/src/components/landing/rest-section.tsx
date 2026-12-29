import type { ManualSource } from "@lab/controller/sources/manual";
import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { InlineStamp } from "@lab/ui/components/manual/stamp";
import { TickRuler } from "@lab/ui/components/manual/tick-ruler";
import type { TickRulerHandle } from "@lab/ui/components/manual/tick-ruler";
import { useEffect, useRef, useState } from "react";

import { measureRest, startRest } from "@/checks/rest-measurement";
import type { RestMeasurement } from "@/checks/rest-measurement";
import { RestPlate } from "@/components/rest-plate";
import { formatPercent } from "@/diagnosis/format";
import { STICK_CENTER_MAX } from "@/diagnosis/thresholds";
import { verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";

const START = startRest(1);

/** Runs the measurement on every frame, but renders only when the phase changes. */
const useRestMeasurement = (
  /** Changes with the source or the fault: what was measured no longer holds. */
  subject: string | null,
  onProgress: (progress: number) => void
) => {
  const [shown, setShown] = useState({ measurement: START, subject });
  const state = useRef(START);
  const report = useRef(onProgress);
  useEffect(() => {
    report.current = onProgress;
  }, [onProgress]);
  useEffect(() => {
    state.current = START;
    report.current(0);
    if (!subject) {
      return;
    }
    return useControllerStore.subscribe(({ frame }, previous) => {
      if (frame === previous.frame) {
        return;
      }
      const before = state.current;
      const next = measureRest(before, [frame.sticks.left], frame.t);
      state.current = next;
      report.current(next.progress);
      if (next.phase !== before.phase) {
        setShown({ measurement: next, subject });
      }
    });
  }, [subject]);
  const reset = () => {
    state.current = START;
    setShown({ measurement: START, subject });
  };
  const measurement = shown.subject === subject ? shown.measurement : START;
  return { measurement, reset };
};

const DEMO_MS = 700;

const Result = ({ measurement }: { measurement: RestMeasurement }) => {
  const { phase } = measurement;
  const rest = measurement.rest?.[0];
  if (!rest) {
    return (
      <p className="text-lg">
        {phase === "measuring"
          ? m.landing_rest_measuring()
          : m.landing_rest_waiting()}
      </p>
    );
  }
  const offset = Math.hypot(rest.x, rest.y);
  const good = offset <= STICK_CENTER_MAX;
  const limit = formatPercent(STICK_CENTER_MAX);
  return (
    <>
      <p className="type-plate text-2xl text-balance sm:text-3xl">
        {m.landing_rest_result({ percent: formatPercent(offset) })}
      </p>
      <InlineStamp tone={good ? "ok" : "offspec"} className="whitespace-normal">
        {verdictName(good ? "approved" : "out-of-spec")}
      </InlineStamp>
      <p className="max-w-prose text-base">
        {good ? m.landing_rest_good({ limit }) : m.landing_rest_bad({ limit })}
      </p>
    </>
  );
};

/** The signature of the page: feel the drift, then see it measured. */
export const RestSection = ({
  manual,
  isReal,
  active,
  className,
}: {
  manual: ManualSource;
  isReal: boolean;
  /** Measures only while the section is being read. */
  active: boolean;
  className?: string;
}) => {
  const ruler = useRef<TickRulerHandle>(null);
  const source = isReal ? "real" : "simulated";
  const subject = active ? source : null;
  const { measurement, reset } = useRestMeasurement(subject, (progress) =>
    ruler.current?.set(progress)
  );
  const demo = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(demo.current), []);
  const { phase } = measurement;
  const rest = measurement.rest?.[0] ?? null;

  const moveForMe = () => {
    manual.moveStick("left", -0.8, 0.5);
    clearTimeout(demo.current);
    demo.current = setTimeout(() => manual.moveStick("left", 0, 0), DEMO_MS);
  };

  return (
    <LandingSection
      id="rest"
      figure="2"
      caption={m.landing_rest_plate()}
      title={m.landing_rest_title()}
      className={className}
    >
      <p className="max-w-prose text-lg leading-relaxed">
        {m.landing_rest_text()}
      </p>
      <p className="max-w-prose border-l-4 border-signal pl-3 text-base leading-relaxed">
        {isReal ? m.landing_rest_how_live() : m.landing_rest_how()}
      </p>
      <div className="grid items-center gap-6 border-2 border-rule bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] sm:p-6">
        <div className="flex flex-col items-center gap-2">
          <RestPlate
            stick="left"
            zoomed={phase === "measuring" || phase === "done"}
            rest={rest}
            onMove={
              isReal
                ? undefined
                : (position) =>
                    manual.moveStick("left", position?.x ?? 0, position?.y ?? 0)
            }
            className="w-full max-w-72"
          />
          <p className="text-center text-sm text-muted-foreground">
            {m.landing_rest_limit({ limit: formatPercent(STICK_CENTER_MAX) })}
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-4 max-sm:order-first">
          <TickRuler ref={ruler} />
          <div aria-live="polite" className="flex min-h-36 flex-col gap-3">
            <Result measurement={measurement} />
          </div>
          <div className="flex flex-wrap gap-2">
            {isReal ? null : (
              <Button variant="outline" size="lg" onClick={moveForMe}>
                {m.landing_rest_demo()}
              </Button>
            )}
            {phase === "done" ? (
              <Button variant="ghost" size="lg" onClick={reset}>
                {m.landing_rest_again()}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </LandingSection>
  );
};
