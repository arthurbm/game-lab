import type { ControllerInfo } from "@lab/controller/contract";
import { Button } from "@lab/ui/components/button";
import { InlineStamp } from "@lab/ui/components/manual/stamp";
import type { StampTone } from "@lab/ui/components/manual/stamp";
import { TickRuler } from "@lab/ui/components/manual/tick-ruler";
import type { TickRulerHandle } from "@lab/ui/components/manual/tick-ruler";
import { useRef } from "react";

import { signalProgress } from "@/checks/signal-check";
import type {
  SignalCheck,
  SignalFinding,
  SignalResult,
} from "@/checks/signal-check";
import { useControllerFrame } from "@/hooks/use-controller-frame";
import { formatMs, formatWhole } from "@/lib/format";
import { m } from "@/paraglide/messages.js";
import { useChecksStore } from "@/stores/checks";
import type { SignalEntry } from "@/stores/checks";

import { CheckPlate, Readings } from "./check-plate";
import { InterruptionNote } from "./interruption-note";
import { SignalStrip } from "./signal-strip";
import { VisitLog } from "./visit-log";

const FINDINGS: Record<
  SignalFinding,
  { tone: StampTone; label: () => string; text: () => string }
> = {
  drops: {
    label: m.tools_signal_drops,
    text: m.tools_signal_drops_text,
    tone: "fault",
  },
  even: {
    label: m.tools_signal_even,
    text: m.tools_signal_even_text,
    tone: "ok",
  },
  "not-enough": {
    label: m.tools_signal_not_enough,
    text: m.tools_signal_not_enough_text,
    tone: "untested",
  },
  "short-gaps": {
    label: m.tools_signal_short_gaps,
    text: m.tools_signal_short_gaps_text,
    tone: "attention",
  },
};

const Progress = () => {
  const ruler = useRef<TickRulerHandle>(null);
  useControllerFrame(() => {
    const { signal } = useChecksStore.getState();
    ruler.current?.set(signal ? signalProgress(signal) : 0);
  });
  return <TickRuler ref={ruler} />;
};

const SignalReadings = ({ finding, stability }: SignalResult) => {
  if (!stability || finding === "not-enough") {
    return null;
  }
  return (
    <Readings
      rows={[
        {
          label: m.tools_signal_rate(),
          value: formatWhole(stability.readingsPerSecond),
        },
        {
          label: m.tools_signal_typical(),
          value: formatMs(stability.medianIntervalMs),
        },
        {
          label: m.tools_signal_longest(),
          value: formatMs(stability.longestGapMs),
        },
        { label: m.tools_signal_gaps(), value: formatWhole(stability.gaps) },
      ]}
    />
  );
};

const measured =
  (read: (stability: NonNullable<SignalResult["stability"]>) => string) =>
  ({ result }: SignalEntry) =>
    result.stability && result.finding !== "not-enough"
      ? read(result.stability)
      : "–";

const COLUMNS = [
  {
    label: m.tools_signal_finding,
    value: ({ result }: SignalEntry) => FINDINGS[result.finding].label(),
  },
  {
    label: m.tools_signal_rate,
    value: measured((s) => formatWhole(s.readingsPerSecond)),
  },
  {
    label: m.tools_signal_longest,
    value: measured((s) => formatMs(s.longestGapMs)),
  },
  { label: m.tools_signal_gaps, value: measured((s) => formatWhole(s.gaps)) },
];

/** What to do now, or what was found. Read aloud as it changes. */
const Status = ({
  phase,
  finding,
  unreadable,
}: {
  phase: SignalCheck["phase"] | "idle";
  finding: (typeof FINDINGS)[SignalFinding] | null;
  unreadable: boolean;
}) => {
  const running = phase === "waiting" || phase === "recording";
  return (
    <div aria-live="polite" className="flex flex-col gap-2">
      <InterruptionNote check="signal" />
      {unreadable ? (
        <p className="max-w-prose text-base">{m.tools_drift_unreadable()}</p>
      ) : null}
      {running ? (
        <p className="type-plate text-xl text-balance sm:text-2xl">
          {phase === "waiting"
            ? m.tools_signal_waiting()
            : m.tools_signal_recording()}
        </p>
      ) : null}
      {finding ? (
        <>
          <InlineStamp
            tone={finding.tone}
            className="text-base whitespace-normal"
          >
            {finding.label()}
          </InlineStamp>
          <p className="max-w-prose text-base">{finding.text()}</p>
        </>
      ) : null}
    </div>
  );
};

export const SignalPlate = ({ info }: { info: ControllerInfo | null }) => {
  const phase = useChecksStore((state) => state.signal?.phase ?? "idle");
  const result = useChecksStore((state) => state.signal?.result ?? null);
  const log = useChecksStore((state) => state.signalLog);
  const start = useChecksStore((state) => state.startSignal);
  const cancel = useChecksStore((state) => state.cancel);
  const running = phase === "waiting" || phase === "recording";
  const finding = result ? FINDINGS[result.finding] : null;
  const suspicious =
    result?.finding === "drops" || result?.finding === "short-gaps";
  const readable = info?.capabilities.sticks?.length !== 0;

  return (
    <CheckPlate
      id="signal"
      figure="2"
      title={m.tools_signal_title()}
      caption={m.tools_signal_caption()}
      drawing={<SignalStrip />}
      log={
        <VisitLog
          entries={log}
          columns={COLUMNS.map(({ label, value }) => ({
            label: label(),
            value,
          }))}
        />
      }
    >
      <p className="max-w-prose text-lg leading-relaxed">
        {m.tools_signal_text()}
      </p>
      {running ? <Progress /> : null}
      <Status phase={phase} finding={finding} unreadable={!readable} />
      {result ? <SignalReadings {...result} /> : null}
      {suspicious ? (
        <div>
          <h3 className="type-plate text-base">{m.tools_cause()}</h3>
          <p className="mt-1 max-w-prose text-base">{m.tools_signal_cause()}</p>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        {running ? (
          <Button variant="ghost" size="lg" onClick={cancel}>
            {m.tools_cancel()}
          </Button>
        ) : (
          <Button size="lg" disabled={!info || !readable} onClick={start}>
            {phase === "done" ? m.tools_again() : m.tools_signal_start()}
          </Button>
        )}
      </div>
      <div className="flex max-w-prose flex-col gap-2 text-sm text-muted-foreground">
        <p>{m.tools_signal_compare()}</p>
        <p>{m.tools_signal_honest()}</p>
        {info?.source === "gamepad" ? (
          <p className="border-l-4 border-signal pl-3 text-foreground">
            {m.tools_signal_basic()}
          </p>
        ) : null}
      </div>
    </CheckPlate>
  );
};
