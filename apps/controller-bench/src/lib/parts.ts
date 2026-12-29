import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type {
  ButtonId,
  Capabilities,
  ControllerModel,
} from "@lab/controller/contract";
import type { CalloutSide } from "@lab/ui/components/manual/callout";
import type { StampTone } from "@lab/ui/components/manual/stamp";

import type { Results, Step, Verdict } from "@/diagnosis/contract";
import { m } from "@/paraglide/messages.js";
import type { PartId } from "@/scene/contract";

export interface Part {
  /** Position number in the figure and in the parts list. */
  position: number;
  /** Anchor in the scene. */
  id: PartId;
  button: ButtonId;
  side: CalloutSide;
}

/** The figure's reading order: left, right and center. */
export const PARTS: Part[] = [
  { id: "l1", button: "l1", side: "left" },
  { id: "l2", button: "l2", side: "left" },
  { id: "share", button: "share", side: "left" },
  { id: "dpadUp", button: "dpadUp", side: "left" },
  { id: "dpadLeft", button: "dpadLeft", side: "left" },
  { id: "dpadRight", button: "dpadRight", side: "left" },
  { id: "dpadDown", button: "dpadDown", side: "left" },
  { id: "stick-left", button: "l3", side: "left" },
  { id: "r1", button: "r1", side: "right" },
  { id: "r2", button: "r2", side: "right" },
  { id: "options", button: "options", side: "right" },
  { id: "triangle", button: "triangle", side: "right" },
  { id: "circle", button: "circle", side: "right" },
  { id: "square", button: "square", side: "right" },
  { id: "cross", button: "cross", side: "right" },
  { id: "stick-right", button: "r3", side: "right" },
  { id: "touchpad", button: "touchpad", side: "top" },
  { id: "ps", button: "ps", side: "bottom" },
].map((part, index) => ({ ...part, position: index + 1 }) as Part);

export const PART_BY_BUTTON = Object.fromEntries(
  PARTS.map((part) => [part.button, part])
) as Record<ButtonId, Part>;

export const VERDICT_TONES: Record<Verdict, StampTone> = {
  approved: "ok",
  intermittent: "attention",
  "no-response": "fault",
  "out-of-spec": "offspec",
  untested: "untested",
};

export const stepPart = (step: Step): PartId | null => {
  switch (step.kind) {
    case "rest": {
      return null;
    }
    case "button": {
      return PART_BY_BUTTON[step.button].id;
    }
    case "trigger": {
      return step.trigger;
    }
    case "stick": {
      return `stick-${step.stick}`;
    }
    case "touchpad": {
      return "touch-surface";
    }
    default: {
      return step satisfies never;
    }
  }
};

type Labels = Record<ButtonId, () => string>;

const text = (label: string) => () => label;

/** What an unrecognized controller gets: names by position. */
const POSITIONAL: Labels = {
  circle: m.bench_button_right,
  cross: m.bench_button_bottom,
  dpadDown: m.bench_button_dpad_down,
  dpadLeft: m.bench_button_dpad_left,
  dpadRight: m.bench_button_dpad_right,
  dpadUp: m.bench_button_dpad_up,
  l1: text("L1"),
  l2: text("L2"),
  l3: m.bench_button_left_stick,
  options: text("Start"),
  ps: m.bench_button_center,
  r1: text("R1"),
  r2: text("R2"),
  r3: m.bench_button_right_stick,
  share: text("Select"),
  square: m.bench_button_left,
  touchpad: m.bench_button_touchpad,
  triangle: m.bench_button_top,
};

const PLAYSTATION: Labels = {
  ...POSITIONAL,
  circle: m.bench_button_circle,
  cross: m.bench_button_cross,
  l3: text("L3"),
  options: text("Options"),
  ps: m.bench_button_ps,
  r3: text("R3"),
  share: text("Share"),
  square: m.bench_button_square,
  triangle: m.bench_button_triangle,
};

const XBOX: Labels = {
  ...POSITIONAL,
  circle: text("B"),
  cross: text("A"),
  l1: text("LB"),
  l2: text("LT"),
  options: text("Menu"),
  ps: m.bench_button_xbox,
  r1: text("RB"),
  r2: text("RT"),
  share: text("View"),
  square: text("X"),
  triangle: text("Y"),
};

/** Our ids are positions, and Nintendo swaps A with B and X with Y. */
const SWITCH: Labels = {
  ...POSITIONAL,
  circle: text("A"),
  cross: text("B"),
  l1: text("L"),
  l2: text("ZL"),
  options: text("+"),
  ps: text("Home"),
  r1: text("R"),
  r2: text("ZR"),
  share: text("−"),
  square: text("Y"),
  triangle: text("X"),
};

const LABELS: Record<ControllerModel, Labels> = {
  dualsense: { ...PLAYSTATION, share: text("Create") },
  dualshock4: PLAYSTATION,
  "joy-con": SWITCH,
  "switch-pro": SWITCH,
  unknown: POSITIONAL,
  "xbox-one": XBOX,
};

/** The button's name as printed on that model, in the current locale. */
export const buttonName = (
  button: ButtonId,
  model: ControllerModel = "dualshock4"
): string => LABELS[model][button]();

export const stepName = (
  step: Step,
  model: ControllerModel = "dualshock4"
): string => {
  switch (step.kind) {
    case "rest": {
      return m.bench_step_rest();
    }
    case "button": {
      return buttonName(step.button, model);
    }
    case "trigger": {
      return m.bench_step_trigger({ trigger: buttonName(step.trigger, model) });
    }
    case "stick": {
      return step.stick === "left"
        ? m.bench_step_stick_left()
        : m.bench_step_stick_right();
    }
    case "touchpad": {
      return m.bench_step_touchpad();
    }
    default: {
      return step satisfies never;
    }
  }
};

const VERDICT_NAMES: Record<Verdict, () => string> = {
  approved: m.bench_verdict_approved,
  intermittent: m.bench_verdict_intermittent,
  "no-response": m.bench_verdict_no_response,
  "out-of-spec": m.bench_verdict_out_of_spec,
  untested: m.bench_verdict_untested,
};

export const verdictName = (verdict: Verdict): string =>
  VERDICT_NAMES[verdict]();

export const stepKey = (step: Step): string => {
  switch (step.kind) {
    case "rest":
    case "touchpad": {
      return step.kind;
    }
    case "button": {
      return `button-${step.button}`;
    }
    case "trigger": {
      return `trigger-${step.trigger}`;
    }
    case "stick": {
      return `stick-${step.stick}`;
    }
    default: {
      return step satisfies never;
    }
  }
};

/** Rest has no verdict of its own: it only reports a stuck button. */
export const stepVerdict = (step: Step, results: Results): Verdict => {
  switch (step.kind) {
    case "rest": {
      return Object.values(results.buttons).some((b) => b.stuck)
        ? "out-of-spec"
        : "approved";
    }
    case "button": {
      return results.buttons[step.button].verdict;
    }
    case "trigger": {
      return results.triggers[step.trigger].verdict;
    }
    case "stick": {
      return results.sticks[step.stick].verdict;
    }
    case "touchpad": {
      return results.touchpad.verdict;
    }
    default: {
      return step satisfies never;
    }
  }
};

/** Every item of a report, in checklist order, that this reading can reach. */
export const checklistFor = (capabilities: Capabilities): Step[] => {
  const { buttons, analogTriggers, touchpad } = capabilities;
  const steps: Step[] = PARTS.filter((part) =>
    buttons.includes(part.button)
  ).map((part) => ({ button: part.button, kind: "button" }));
  if (analogTriggers) {
    steps.push(
      { kind: "trigger", trigger: "l2" },
      { kind: "trigger", trigger: "r2" }
    );
  }
  steps.push(
    { kind: "stick", stick: "left" },
    { kind: "stick", stick: "right" }
  );
  if (touchpad) {
    steps.push({ kind: "touchpad" });
  }
  return steps;
};

/** Everything a test covers on a fully readable controller. */
export const CHECKLIST: Step[] = checklistFor(FULL_DUALSHOCK4);

/** Steps to redo. Rest joins them when the fault depends on it. */
export const failedSteps = (
  results: Results,
  checklist = CHECKLIST
): Step[] => {
  const failed = checklist.filter(
    (step) => stepVerdict(step, results) !== "approved"
  );
  const needsRest =
    failed.some((step) => step.kind === "stick") ||
    BUTTONS.some((button) => results.buttons[button].stuck);
  return needsRest ? [{ kind: "rest" }, ...failed] : failed;
};

const SEVERITY: Verdict[] = [
  "no-response",
  "out-of-spec",
  "intermittent",
  "untested",
  "approved",
];

const worst = (verdicts: Verdict[]) =>
  SEVERITY.find((v) => verdicts.includes(v)) ?? "untested";

/** Each part's color in the scene. A part with two tests shows the worse one. */
export const sceneVerdicts = (
  results: Results
): Partial<Record<PartId, Verdict>> => {
  const { buttons, triggers, sticks, touchpad } = results;
  const map: Partial<Record<PartId, Verdict>> = {};
  for (const part of PARTS) {
    map[part.id] = buttons[part.button].verdict;
  }
  map.l2 = worst([buttons.l2.verdict, triggers.l2.verdict]);
  map.r2 = worst([buttons.r2.verdict, triggers.r2.verdict]);
  map["stick-left"] = worst([buttons.l3.verdict, sticks.left.verdict]);
  map["stick-right"] = worst([buttons.r3.verdict, sticks.right.verdict]);
  map.l3 = map["stick-left"];
  map.r3 = map["stick-right"];
  map.touchpad = worst([buttons.touchpad.verdict, touchpad.verdict]);
  map["touch-surface"] = map.touchpad;
  return map;
};

export const countVerdicts = (
  results: Results,
  checklist = CHECKLIST
): Record<Verdict, number> => {
  const counts: Record<Verdict, number> = {
    approved: 0,
    intermittent: 0,
    "no-response": 0,
    "out-of-spec": 0,
    untested: 0,
  };
  for (const step of checklist) {
    counts[stepVerdict(step, results)] += 1;
  }
  return counts;
};

const overallName = (verdict: Verdict) => {
  if (verdict === "approved") {
    return m.bench_verdict_approved();
  }
  return verdict === "untested"
    ? m.bench_overall_incomplete()
    : m.bench_overall_faults();
};

/** The stamp for the whole controller, from its worst item. */
export const overallStamp = (
  results: Results,
  checklist = CHECKLIST
): { tone: StampTone; label: string } => {
  const verdict = worst(checklist.map((step) => stepVerdict(step, results)));
  return { label: overallName(verdict), tone: VERDICT_TONES[verdict] };
};
