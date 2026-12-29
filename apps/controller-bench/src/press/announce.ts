/** What a screen reader hears while the press runs. Never the time that is left. */

import type { ControllerModel } from "@lab/controller/contract";

import { demonstrationOf, requestFor } from "@/components/guided/request";
import type { Session, Step, Verdict } from "@/diagnosis/contract";
import { buttonName, stepName, verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import { operationOf } from "./operations";

export interface Moment {
  session: Pick<Session, "index" | "pulse" | "steps" | "waitingRelease"> | null;
  /** Closed requests of the current button: answered or not. */
  marks: readonly boolean[];
  stamped: { count: number; step: Step; verdict: Verdict } | null;
}

interface Scene {
  model: ControllerModel;
  /** A button is down now. */
  held: boolean;
  /** Then nobody is asked for anything: it only tells what happens. */
  simulated: boolean;
}

const instruction = (step: Step, { model, simulated }: Scene): string => {
  if (simulated) {
    return demonstrationOf(step, model);
  }
  const { how, target, verb } = requestFor(step, model);
  return `${verb}: ${target}. ${how}`;
};

const stepOf = ({ session }: Moment) => session?.steps.at(session.index);

const isAsking = ({ session }: Moment) =>
  session !== null && session.pulse !== null && !session.waitingRelease;

/** The answer to the request that just closed. */
const answerLines = (before: Moment, now: Moment, scene: Scene): string[] => {
  if (now.marks.length <= before.marks.length) {
    return [];
  }
  const line = now.marks.at(-1) ? m.press_say_answered() : m.press_say_missed();
  return scene.held && !scene.simulated
    ? [line, m.press_say_release()]
    : [line];
};

/** The verdict of the item that just ended. */
const verdictLines = (before: Moment, { stamped }: Moment, { model }: Scene) =>
  stamped &&
  stamped.count !== before.stamped?.count &&
  stamped.step.kind !== "rest"
    ? [
        m.press_progress_last({
          item: stepName(stamped.step, model),
          verdict: verdictName(stamped.verdict),
        }),
      ]
    : [];

const operationLines = (
  last: Step | undefined,
  step: Step,
  scene: Scene
): string[] => {
  const operation = operationOf(step).title();
  if (step.kind !== "button") {
    const request = instruction(step, scene);
    return [m.press_say_operation({ operation, request })];
  }
  // Between two buttons the next request already says which one it is.
  return last?.kind === "button" ? [] : [`${operation}.`];
};

/** The lines that a change from one moment to the next adds, in order. */
export const announcements = (
  before: Moment,
  now: Moment,
  scene: Scene
): string[] => {
  const lines = [
    ...answerLines(before, now, scene),
    ...verdictLines(before, now, scene),
  ];
  const last = stepOf(before);
  const step = stepOf(now);
  const moved = step !== last;
  if (step && moved) {
    lines.push(...operationLines(last, step, scene));
  }
  const pulse = now.session?.pulse;
  if (
    step?.kind === "button" &&
    pulse &&
    isAsking(now) &&
    (moved || !isAsking(before))
  ) {
    lines.push(
      m.press_say_request({
        button: buttonName(step.button, scene.model),
        index: pulse.index + 1,
        total: pulse.total,
      })
    );
  }
  return lines;
};
