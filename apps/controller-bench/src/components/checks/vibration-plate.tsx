import type { ControllerInfo } from "@lab/controller/contract";
import type { RumbleResult } from "@lab/controller/rumble";
import { Button } from "@lab/ui/components/button";
import { InlineStamp } from "@lab/ui/components/manual/stamp";
import type { StampTone } from "@lab/ui/components/manual/stamp";
import { SquareIcon } from "lucide-react";
import { useState } from "react";

import { MOTORS, judgeVibration } from "@/checks/vibration";
import type {
  Answers,
  MotorChoice,
  VibrationFinding,
} from "@/checks/vibration";
import { useVibration } from "@/hooks/use-vibration";
import type { Vibration } from "@/hooks/use-vibration";
import { m } from "@/paraglide/messages.js";

import { CheckPlate } from "./check-plate";
import { MotorFigure } from "./motor-figure";

const NAMES: Record<MotorChoice, () => string> = {
  both: m.tools_vibration_both,
  strong: m.tools_vibration_strong,
  weak: m.tools_vibration_weak,
};

const FINDINGS: Record<
  VibrationFinding,
  { tone: StampTone; text: () => string }
> = {
  "all-felt": { text: m.tools_vibration_all_felt, tone: "ok" },
  "none-felt": { text: m.tools_vibration_none_felt, tone: "fault" },
  "one-felt": { text: m.tools_vibration_one_felt, tone: "untested" },
  "strong-missing": {
    text: m.tools_vibration_strong_missing,
    tone: "attention",
  },
  "together-only": {
    text: m.tools_vibration_together_only,
    tone: "untested",
  },
  "weak-missing": { text: m.tools_vibration_weak_missing, tone: "attention" },
};

const MISSING: ReadonlySet<VibrationFinding> = new Set([
  "none-felt",
  "strong-missing",
  "weak-missing",
]);

const PROBLEMS: Record<Exclude<RumbleResult, "done">, () => string> = {
  failed: m.tools_vibration_failed,
  "not-allowed": m.tools_vibration_not_allowed,
  unavailable: m.tools_vibration_unavailable,
};

const Support = () => (
  <div className="flex max-w-prose flex-col gap-2 border-l-4 border-signal pl-3 text-base">
    <p>{m.tools_vibration_support_browsers()}</p>
    <p>{m.tools_vibration_support_controllers()}</p>
  </div>
);

const Question = ({
  motors,
  onAnswer,
}: {
  motors: MotorChoice;
  onAnswer: (felt: boolean) => void;
}) => (
  <fieldset className="flex flex-wrap items-center gap-2">
    <legend className="mb-2 text-base font-semibold">
      {m.tools_vibration_question({ motor: NAMES[motors]() })}
    </legend>
    <Button size="lg" variant="outline" onClick={() => onAnswer(true)}>
      {m.tools_yes()}
    </Button>
    <Button size="lg" variant="outline" onClick={() => onAnswer(false)}>
      {m.tools_no()}
    </Button>
  </fieldset>
);

const AnswerList = ({ answers }: { answers: Answers }) => {
  const answered = MOTORS.filter((motors) => answers[motors] !== undefined);
  return answered.length === 0 ? null : (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {answered.map((motors) => (
        <li key={motors} className="flex flex-wrap gap-x-1.5">
          {NAMES[motors]()}:
          <InlineStamp tone={answers[motors] ? "ok" : "fault"}>
            {answers[motors]
              ? m.tools_vibration_felt()
              : m.tools_vibration_not_felt()}
          </InlineStamp>
        </li>
      ))}
    </ul>
  );
};

/** What the visitor's answers say, kept apart from what may explain them. */
const Finding = ({ finding }: { finding: VibrationFinding }) => (
  <>
    <InlineStamp
      tone={FINDINGS[finding].tone}
      className="items-start text-base whitespace-normal [&>svg]:mt-1"
    >
      {FINDINGS[finding].text()}
    </InlineStamp>
    {MISSING.has(finding) ? (
      <div>
        <h3 className="type-plate text-base">{m.tools_cause()}</h3>
        <p className="mt-1 max-w-prose text-base">
          {m.tools_vibration_cause()}
        </p>
      </div>
    ) : null}
  </>
);

/** What is happening, then the question, then what the answers say. */
const Outcome = ({
  simulated,
  running,
  last,
  answers,
  onAnswer,
}: Pick<Vibration, "last" | "running"> & {
  simulated: boolean;
  answers: Answers;
  onAnswer: (motors: MotorChoice, felt: boolean) => void;
}) => {
  const finding = judgeVibration(answers);
  const problem = last && last.result !== "done" ? last.result : null;
  const asking =
    last?.result === "done" && !simulated && answers[last.motors] === undefined
      ? last.motors
      : null;

  return (
    <div aria-live="polite" className="flex min-h-24 flex-col gap-4">
      {running ? (
        <p className="text-base">
          {simulated
            ? m.tools_vibration_running_simulated({
                motor: NAMES[running](),
              })
            : m.tools_vibration_running({ motor: NAMES[running]() })}
        </p>
      ) : null}
      {last && simulated ? (
        <p className="max-w-prose text-base">
          {m.tools_vibration_nothing_to_feel()}
        </p>
      ) : null}
      {problem ? (
        <>
          <p className="max-w-prose text-base font-semibold">
            {PROBLEMS[problem]()}
          </p>
          {problem === "not-allowed" ? null : <Support />}
        </>
      ) : null}
      {asking ? (
        <Question motors={asking} onAnswer={(felt) => onAnswer(asking, felt)} />
      ) : null}
      <AnswerList answers={answers} />
      {finding && !running && !asking ? <Finding finding={finding} /> : null}
    </div>
  );
};

/** Give it a new `key` for another controller: the answers are about one. */
export const VibrationPlate = ({ info }: { info: ControllerInfo | null }) => {
  const simulated = info?.source === "simulator";
  const supported = simulated || info?.capabilities.rumble === true;
  const { last, running, start, stop } = useVibration(simulated);
  const [answers, setAnswers] = useState<Answers>({});

  const vibrate = (motors: MotorChoice) => {
    // Asking again replaces the earlier answer.
    setAnswers((before) => ({ ...before, [motors]: undefined }));
    void start(motors);
  };

  return (
    <CheckPlate
      id="vibration"
      figure="3"
      title={m.tools_vibration_title()}
      caption={m.tools_vibration_caption()}
      drawing={<MotorFigure running={running} />}
    >
      {simulated || (info && !supported) ? null : (
        <p className="max-w-prose text-lg leading-relaxed">
          {m.tools_vibration_text()}
        </p>
      )}
      {simulated ? (
        <p className="max-w-prose border-l-4 border-signal pl-3 text-base">
          {m.tools_vibration_simulated()}
        </p>
      ) : null}
      {info && !supported ? (
        <>
          <p className="max-w-prose text-base font-semibold">
            {m.tools_vibration_unsupported()}
          </p>
          <Support />
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          {MOTORS.map((motors) => (
            <Button
              key={motors}
              size="lg"
              variant="outline"
              disabled={!info}
              aria-pressed={running === motors}
              className="aria-pressed:bg-primary aria-pressed:text-primary-foreground"
              onClick={() => vibrate(motors)}
            >
              {NAMES[motors]()}
            </Button>
          ))}
          <Button size="lg" disabled={!running} onClick={stop}>
            <SquareIcon aria-hidden className="fill-current" />
            {m.tools_vibration_stop()}
          </Button>
        </div>
      )}
      <Outcome
        simulated={simulated}
        running={running}
        last={last}
        answers={answers}
        onAnswer={(motors, felt) =>
          setAnswers((before) => ({ ...before, [motors]: felt }))
        }
      />
    </CheckPlate>
  );
};
