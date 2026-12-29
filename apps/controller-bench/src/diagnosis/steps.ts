/**
 * Which inputs a test asks for and a report lists. Everything starts from the
 * capabilities: what a source cannot read is never asked for and never failed.
 */

import { BUTTONS } from "@lab/controller/contract";
import type {
  ButtonId,
  Capabilities,
  ControllerInfo,
  ControllerModel,
} from "@lab/controller/contract";
import type { StampTone } from "@lab/ui/components/manual/stamp";

import { CHECKLIST, VERDICT_TONES, stepKey, stepVerdict } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import type { Report, Results, Step, Verdict } from "./contract";

const canRead = (step: Step, capabilities: Capabilities): boolean => {
  if (step.kind === "button") {
    return capabilities.buttons.includes(step.button);
  }
  if (step.kind === "trigger") {
    return capabilities.analogTriggers;
  }
  if (step.kind === "stick") {
    return capabilities.sticks?.includes(step.stick) ?? true;
  }
  return step.kind !== "touchpad" || capabilities.touchpad;
};

/** The steps of a guided test, in the order they are asked. */
export const stepsFor = (capabilities: Capabilities): Step[] => {
  const steps: Step[] = [
    { kind: "rest" },
    ...BUTTONS.map((button): Step => ({ kind: "button", button })),
    { kind: "trigger", trigger: "l2" },
    { kind: "trigger", trigger: "r2" },
    { kind: "stick", stick: "left" },
    { kind: "stick", stick: "right" },
    { kind: "touchpad" },
  ];
  return steps.filter((step) => canRead(step, capabilities));
};

/**
 * What each model has for certain. An input it has but the source cannot read is
 * worth a line in the report; one it may not have (a single Joy-Con, an unknown
 * controller) is not.
 */
const HARDWARE: Record<
  ControllerModel,
  { buttons: readonly ButtonId[]; analogTriggers: boolean; touchpad: boolean }
> = {
  dualsense: { analogTriggers: true, buttons: BUTTONS, touchpad: true },
  dualshock4: { analogTriggers: true, buttons: BUTTONS, touchpad: true },
  "joy-con": { analogTriggers: false, buttons: [], touchpad: false },
  "switch-pro": {
    analogTriggers: false,
    buttons: BUTTONS.filter((button) => button !== "touchpad"),
    touchpad: false,
  },
  unknown: { analogTriggers: false, buttons: [], touchpad: false },
  "xbox-one": {
    analogTriggers: true,
    buttons: BUTTONS.filter((button) => button !== "touchpad"),
    touchpad: false,
  },
};

const hasInput = (step: Step, model: ControllerModel): boolean => {
  const { analogTriggers, buttons, touchpad } = HARDWARE[model];
  if (step.kind === "button") {
    return buttons.includes(step.button);
  }
  if (step.kind === "stick") {
    // A Joy-Con has one stick, and an unknown controller may have any number.
    return model !== "joy-con" && model !== "unknown";
  }
  return step.kind === "trigger" ? analogTriggers : touchpad;
};

type Subject = Pick<ControllerInfo, "capabilities" | "model">;

/** Inputs the source reads, in sheet order. */
export const readableSteps = ({ capabilities }: Subject): Step[] =>
  CHECKLIST.filter((step) => canRead(step, capabilities));

/** Inputs the controller has and this source cannot read. */
export const unreadableSteps = ({ capabilities, model }: Subject): Step[] =>
  CHECKLIST.filter(
    (step) => !canRead(step, capabilities) && hasInput(step, model)
  );

/** Every input a report lists, in sheet order. */
export const reportSteps = ({ capabilities, model }: Subject): Step[] =>
  CHECKLIST.filter(
    (step) => canRead(step, capabilities) || hasInput(step, model)
  );

const POSITIONS = new Map(CHECKLIST.map((step, i) => [stepKey(step), i + 1]));

/** The number on the sheet. Fixed, so it matches the figure on every model. */
export const stepPosition = (step: Step): number =>
  POSITIONS.get(stepKey(step)) ?? 0;

export const isFault = (verdict: Verdict): boolean =>
  verdict !== "approved" && verdict !== "untested";

/** Steps to redo. Rest comes along when a failure depends on it. */
export const stepsToRedo = (
  results: Results,
  capabilities: Capabilities
): Step[] => {
  const pending = CHECKLIST.filter(
    (step) =>
      canRead(step, capabilities) && stepVerdict(step, results) !== "approved"
  );
  const needsRest =
    pending.some((step) => step.kind === "stick") ||
    Object.values(results.buttons).some(({ stuck }) => stuck);
  return needsRest ? [{ kind: "rest" }, ...pending] : pending;
};

export const verdictCounts = ({
  controller,
  results,
}: Report): Record<Verdict, number> => {
  const counts: Record<Verdict, number> = {
    approved: 0,
    intermittent: 0,
    "no-response": 0,
    "out-of-spec": 0,
    untested: 0,
  };
  for (const step of readableSteps(controller)) {
    counts[stepVerdict(step, results)] += 1;
  }
  return counts;
};

const WORST_FIRST: Verdict[] = [
  "no-response",
  "out-of-spec",
  "intermittent",
  "untested",
  "approved",
];

/** The limits were set for the DualShock 4. Elsewhere they are a reference. */
export const isCalibrated = (model: ControllerModel): boolean =>
  model === "dualshock4";

/** The stamp of the whole controller, from its worst input. */
export const overallVerdict = (
  report: Report
): { label: string; tone: StampTone } => {
  const counts = verdictCounts(report);
  const verdict = WORST_FIRST.find((v) => counts[v] > 0) ?? "untested";
  const tone = VERDICT_TONES[verdict];
  if (verdict === "untested") {
    return { label: m.diagnosis_overall_incomplete(), tone };
  }
  const calibrated = isCalibrated(report.controller.model);
  if (verdict === "approved") {
    return {
      label: calibrated
        ? m.diagnosis_overall_approved()
        : m.diagnosis_overall_reference_ok(),
      tone,
    };
  }
  return {
    label: calibrated
      ? m.diagnosis_overall_fault()
      : m.diagnosis_overall_reference_off(),
    tone,
  };
};
