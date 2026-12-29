import type { ControllerInfo, StickId } from "@lab/controller/contract";
import { Button } from "@lab/ui/components/button";
import { InlineStamp } from "@lab/ui/components/manual/stamp";
import { TickRuler } from "@lab/ui/components/manual/tick-ruler";
import type { TickRulerHandle } from "@lab/ui/components/manual/tick-ruler";
import { useRef } from "react";
import { useShallow } from "zustand/react/shallow";

import { driftProgress } from "@/checks/drift-check";
import type { DriftCheck, StickDrift } from "@/checks/drift-check";
import { outlinePoints } from "@/checks/edge-turn";
import { RestPlate } from "@/components/rest-plate";
import type { Verdict } from "@/diagnosis/contract";
import { reachReasons, restReasons } from "@/diagnosis/describe";
import { formatPercent } from "@/diagnosis/format";
import { centerOffset, reachOf } from "@/diagnosis/results";
import { isCalibrated } from "@/diagnosis/steps";
import { STICK_CENTER_MAX } from "@/diagnosis/thresholds";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { VERDICT_TONES, stepName, verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { useChecksStore } from "@/stores/checks";
import type { DriftEntry } from "@/stores/checks";

import { CheckPlate, Readings } from "./check-plate";
import { InterruptionNote } from "./interruption-note";
import { VisitLog } from "./visit-log";

type View = "idle" | "waiting" | "settling" | "measuring" | "edge" | "done";

const viewOf = (check: DriftCheck | null): View => {
  if (!check) {
    return "idle";
  }
  if (check.phase !== "rest") {
    return check.phase;
  }
  // The rest is only "done" once the turn has begun.
  return check.rest.phase === "done" ? "edge" : check.rest.phase;
};

const BOTH: readonly StickId[] = ["left", "right"];

const nameOf = (stick: StickId) => stepName({ kind: "stick", stick });

/** Follows the turn at screen rate, without rendering. */
const LiveOutline = ({ stick }: { stick: StickId }) => {
  const shape = useRef<SVGPolygonElement>(null);
  useControllerFrame(() => {
    const { drift } = useChecksStore.getState();
    const turn = drift?.turns[drift.sticks.indexOf(stick)];
    shape.current?.setAttribute(
      "points",
      turn ? outlinePoints(turn.outline, 100) : ""
    );
  });
  return (
    <polygon
      ref={shape}
      className="fill-signal/20 stroke-signal"
      strokeWidth={2}
    />
  );
};

const Sticks = ({
  view,
  sticks,
}: {
  view: View;
  sticks: readonly StickId[];
}) => {
  const results = useChecksStore((state) => state.drift?.results ?? null);
  const pushed = useChecksStore((state) => state.drift?.rest.pushed ?? null);
  const turning = view === "edge" || view === "done";
  return (
    <div className="flex flex-col gap-3">
      <div className="grid auto-cols-fr grid-flow-col gap-3 sm:gap-6">
        {sticks.map((stick, index) => (
          <div key={stick} className="flex flex-col items-center gap-2">
            <RestPlate
              stick={stick}
              zoomed={view === "measuring"}
              rest={results?.[index]?.rest ?? null}
              className="w-full max-w-72 overflow-visible"
            >
              {turning ? <LiveOutline stick={stick} /> : null}
            </RestPlate>
            <p className="bg-background px-1 text-center text-sm font-semibold">
              {nameOf(stick)}
            </p>
            {view === "waiting" ? (
              <InlineStamp
                tone={pushed?.[index] ? "ok" : "untested"}
                className="bg-background px-1 whitespace-normal"
              >
                {pushed?.[index]
                  ? m.tools_drift_moved()
                  : m.tools_drift_not_moved()}
              </InlineStamp>
            ) : null}
          </div>
        ))}
      </div>
      <p className="mx-auto w-fit bg-background px-2 text-center text-sm">
        {m.tools_drift_limit({ limit: formatPercent(STICK_CENTER_MAX) })}
      </p>
    </div>
  );
};

/** Follows the check at screen rate, without rendering. */
const Progress = () => {
  const ruler = useRef<TickRulerHandle>(null);
  useControllerFrame(() => {
    const { drift } = useChecksStore.getState();
    ruler.current?.set(drift ? driftProgress(drift) : 0);
  });
  return <TickRuler ref={ruler} />;
};

/** Other controllers are compared with these limits, not approved by them. */
const verdictLabel = (verdict: Verdict, calibrated: boolean) => {
  if (!calibrated && verdict === "approved") {
    return m.diagnosis_overall_reference_ok();
  }
  if (!calibrated && verdict === "out-of-spec") {
    return m.diagnosis_overall_reference_off();
  }
  return verdictName(verdict);
};

const summaryOf = (result: StickDrift) => {
  const { moved, turned, verdict } = result;
  const name = nameOf(result.stick);
  if (verdict === "approved") {
    return m.diagnosis_stick_ok({ name });
  }
  const reasons = restReasons(result);
  if (turned) {
    reasons.push(...reachReasons(result));
  }
  const found =
    reasons.length > 0
      ? `${name}: ${reasons.join("; ")}.`
      : m.tools_drift_rest_ok({ name });
  if (turned) {
    return found;
  }
  return `${found} ${moved ? m.tools_drift_half_turn() : m.tools_drift_no_turn()}`;
};

const Result = ({
  result,
  calibrated,
}: {
  result: StickDrift;
  calibrated: boolean;
}) => (
  <div className="flex flex-col gap-1">
    <InlineStamp
      tone={VERDICT_TONES[result.verdict]}
      className="text-base whitespace-normal"
    >
      {verdictLabel(result.verdict, calibrated)}
    </InlineStamp>
    <p className="max-w-prose text-base">{summaryOf(result)}</p>
  </div>
);

const StickReadings = ({ result }: { result: StickDrift }) => {
  const reach = reachOf(result);
  return (
    <div className="flex flex-col gap-2">
      <h3 className="type-plate text-sm">{nameOf(result.stick)}</h3>
      <Readings
        rows={[
          {
            label: m.tools_drift_offset(),
            value: formatPercent(centerOffset(result)),
          },
          {
            label: m.tools_drift_wavering(),
            value: formatPercent(result.rest.noise),
          },
          {
            label: m.tools_drift_reach(),
            value: `↑${formatPercent(reach.up)} ↓${formatPercent(reach.down)} ←${formatPercent(reach.left)} →${formatPercent(reach.right)}`,
          },
        ]}
      />
    </div>
  );
};

const INSTRUCTIONS: Record<Exclude<View, "done" | "idle">, () => string> = {
  edge: m.tools_drift_edge,
  measuring: m.tools_drift_measuring,
  settling: m.tools_drift_settling,
  waiting: m.tools_drift_waiting,
};

const DriftResults = ({ results }: { results: readonly StickDrift[] }) => {
  const info = useChecksStore((state) => state.driftLog[0]?.info);
  const calibrated = info ? isCalibrated(info.model) : false;
  return results.map((result) => (
    <Result key={result.stick} result={result} calibrated={calibrated} />
  ));
};

const Details = ({ results }: { results: readonly StickDrift[] }) => (
  <>
    {results.map((result) => (
      <StickReadings key={result.stick} result={result} />
    ))}
    {results.some((result) => restReasons(result).length > 0) ? (
      <div>
        <h3 className="type-plate text-base">{m.tools_cause()}</h3>
        <p className="mt-1 max-w-prose text-base">{m.tools_drift_cause()}</p>
      </div>
    ) : null}
  </>
);

const Controls = ({ view, enabled }: { view: View; enabled: boolean }) => {
  const { cancel, finishTurn, measureNow, startDrift } = useChecksStore(
    useShallow((state) => ({
      cancel: state.cancel,
      finishTurn: state.finishTurn,
      measureNow: state.measureNow,
      startDrift: state.startDrift,
    }))
  );
  if (view === "idle" || view === "done") {
    return (
      <Button size="lg" disabled={!enabled} onClick={startDrift}>
        {view === "done" ? m.tools_again() : m.tools_drift_start()}
      </Button>
    );
  }
  return (
    <>
      {view === "waiting" ? (
        <Button variant="outline" size="lg" onClick={measureNow}>
          {m.tools_drift_measure_now()}
        </Button>
      ) : null}
      {view === "edge" ? (
        <Button variant="outline" size="lg" onClick={finishTurn}>
          {m.tools_drift_finish()}
        </Button>
      ) : null}
      <Button variant="ghost" size="lg" onClick={cancel}>
        {m.tools_cancel()}
      </Button>
    </>
  );
};

const offsetIn =
  (stick: StickId) =>
  ({ results }: DriftEntry) => {
    const result = results.find((candidate) => candidate.stick === stick);
    return result
      ? `${formatPercent(centerOffset(result))} ± ${formatPercent(result.rest.noise)}`
      : "–";
  };

export const DriftPlate = ({ info }: { info: ControllerInfo | null }) => {
  const view = useChecksStore((state) => viewOf(state.drift));
  const results = useChecksStore((state) => state.drift?.results ?? null);
  const measured = useChecksStore((state) => state.drift?.sticks ?? null);
  const log = useChecksStore((state) => state.driftLog);
  const readable = info?.capabilities.sticks ?? BOTH;
  const sticks = measured ?? readable;

  return (
    <CheckPlate
      id="drift"
      figure="1"
      title={m.tools_drift_title()}
      caption={m.tools_drift_caption()}
      drawing={
        <Sticks view={view} sticks={sticks.length > 0 ? sticks : BOTH} />
      }
      log={
        <VisitLog
          entries={log}
          columns={[
            { label: nameOf("left"), value: offsetIn("left") },
            { label: nameOf("right"), value: offsetIn("right") },
          ]}
        />
      }
    >
      <p className="max-w-prose text-lg leading-relaxed">
        {m.tools_drift_text()}
      </p>
      {view === "idle" || view === "done" ? null : <Progress />}
      <div aria-live="polite" className="flex flex-col gap-4">
        <InterruptionNote check="drift" />
        {info && readable.length === 0 ? (
          <p className="max-w-prose text-base">{m.tools_drift_unreadable()}</p>
        ) : null}
        {view === "idle" || view === "done" ? null : (
          <p className="type-plate text-xl text-balance sm:text-2xl">
            {INSTRUCTIONS[view]()}
          </p>
        )}
        {results ? <DriftResults results={results} /> : null}
      </div>
      {results ? <Details results={results} /> : null}
      <div className="flex flex-wrap gap-2">
        <Controls view={view} enabled={info !== null && readable.length > 0} />
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        {m.tools_drift_reference()}
      </p>
    </CheckPlate>
  );
};
