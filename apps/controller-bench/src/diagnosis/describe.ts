/**
 * Writes the opinion of a report by rules, in the current locale. The engine only
 * sees symptoms, so measurements and probable causes are kept apart.
 *
 * What the DualShock 4 rules assume about how it is built: one conductive film
 * carries the contacts of the face buttons, the d-pad, L1/L2/R1/R2, Share, Options
 * and the PS button. L3 and R3 sit inside each stick module. The touchpad click is
 * on the touchpad's own board. None of this holds for other controllers, which get
 * the measurements and generic next steps.
 */

import type { ButtonId, StickId, TriggerId } from "@lab/controller/contract";

import { buttonName, stepName, stepPart, stepVerdict } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import type { PartId } from "@/scene/contract";

import type { ButtonResult, Report, Step, StickResult } from "./contract";
import { formatList, formatPercent } from "./format";
import { centerOffset, isNoisy, isOffCenter, shortDirections } from "./results";
import type { Direction } from "./results";
import { isCalibrated, isFault, readableSteps, unreadableSteps } from "./steps";
import { TRIGGER_FULL_MIN, TRIGGER_REST_MAX } from "./thresholds";

export type Severity = "attention" | "fault" | "info" | "ok";

export interface Finding {
  severity: Severity;
  text: string;
}

export interface Description {
  headline: string;
  /** Only what was measured, worst first. */
  findings: Finding[];
  /** Always probable, and only for models whose construction is known. */
  causes: string[];
  nextSteps: string[];
  /** Set when the limits were not made for this controller. */
  note: string | null;
}

const FILM_LEFT: ButtonId[] = [
  "dpadUp",
  "dpadDown",
  "dpadLeft",
  "dpadRight",
  "l1",
  "l2",
  "share",
];
const FILM_RIGHT: ButtonId[] = [
  "cross",
  "circle",
  "square",
  "triangle",
  "r1",
  "r2",
  "options",
];
const FILM: ButtonId[] = [...FILM_LEFT, ...FILM_RIGHT, "ps"];

const STICK_IDS: StickId[] = ["left", "right"];
const TRIGGER_IDS: TriggerId[] = ["l2", "r2"];
const STICK_CLICKS: Record<StickId, ButtonId> = { left: "l3", right: "r3" };

/** Past this many, a headline with every name stops being one. */
const MAX_NAMES = 3;

const DIRECTION_NAMES: Record<Direction, () => string> = {
  down: () => m.diagnosis_direction_down(),
  left: () => m.diagnosis_direction_left(),
  right: () => m.diagnosis_direction_right(),
  up: () => m.diagnosis_direction_up(),
};

const survey = (report: Report) => {
  const { controller, results } = report;
  const readable = readableSteps(controller);
  const failed = readable.filter((step) => isFault(stepVerdict(step, results)));
  return {
    failed,
    failedButtons: failed.flatMap((step) =>
      step.kind === "button" ? [step.button] : []
    ),
    name: (step: Step) => stepName(step, controller.model),
    readable,
    report,
    unreadable: unreadableSteps(controller),
    untested: readable.filter(
      (step) => stepVerdict(step, results) === "untested"
    ),
  };
};
type Survey = ReturnType<typeof survey>;

const referenceHeadline = ({ failed, name, untested }: Survey): string => {
  if (failed.length > MAX_NAMES) {
    return m.diagnosis_headline_reference_many({ count: failed.length });
  }
  if (failed.length > 0) {
    return m.diagnosis_headline_reference_several({
      count: failed.length,
      names: formatList(failed.map(name)),
    });
  }
  return untested.length > 0
    ? m.diagnosis_headline_ok_partial({ count: untested.length })
    : m.diagnosis_headline_reference_ok();
};

const headline = (view: Survey): string => {
  const { failed, name, readable, report, unreadable, untested } = view;
  if (untested.length === readable.length) {
    return m.diagnosis_headline_none_tested();
  }
  if (!isCalibrated(report.controller.model)) {
    return referenceHeadline(view);
  }
  if (failed.length > MAX_NAMES) {
    return m.diagnosis_headline_many({ count: failed.length });
  }
  if (failed.length > 1) {
    return m.diagnosis_headline_several({
      count: failed.length,
      names: formatList(failed.map(name)),
    });
  }
  const complete = untested.length === 0 && unreadable.length === 0;
  if (failed.length === 1) {
    return complete
      ? m.diagnosis_headline_isolated({ name: name(failed[0]) })
      : m.diagnosis_headline_single({ name: name(failed[0]) });
  }
  if (untested.length > 0) {
    return m.diagnosis_headline_ok_partial({ count: untested.length });
  }
  return complete
    ? m.diagnosis_headline_ok()
    : m.diagnosis_headline_ok_readable();
};

const buttonFinding = (name: string, result: ButtonResult): Finding => {
  const { answered, asked, bounces, stuck, verdict } = result;
  const sentences: string[] = [];
  if (verdict === "no-response") {
    sentences.push(m.diagnosis_button_no_response({ asked, name }));
  } else if (bounces > 0) {
    sentences.push(
      m.diagnosis_button_bounced({ answered, asked, count: bounces, name })
    );
  } else {
    sentences.push(m.diagnosis_button_answered({ answered, asked, name }));
  }
  if (stuck) {
    sentences.push(m.diagnosis_button_stuck());
  }
  return {
    severity: verdict === "no-response" ? "fault" : "attention",
    text: sentences.join(" "),
  };
};

/** What is wrong with a stick nobody is touching. */
export const restReasons = (result: Pick<StickResult, "rest">): string[] => {
  const reasons: string[] = [];
  if (isOffCenter(result)) {
    reasons.push(
      m.diagnosis_stick_off_center({
        percent: formatPercent(centerOffset(result)),
      })
    );
  }
  if (isNoisy(result)) {
    reasons.push(
      m.diagnosis_stick_noisy({ percent: formatPercent(result.rest.noise) })
    );
  }
  return reasons;
};

/** The directions in which a stick fell short, if any. */
export const reachReasons = (result: Pick<StickResult, "range">): string[] => {
  const short = shortDirections(result);
  return short.length > 0
    ? [
        m.diagnosis_stick_short({
          directions: formatList(short.map((id) => DIRECTION_NAMES[id]())),
        }),
      ]
    : [];
};

const stickFinding = (view: Survey, stick: StickId): Finding => {
  const result = view.report.results.sticks[stick];
  const name = view.name({ kind: "stick", stick });
  if (result.verdict === "approved") {
    return { severity: "ok", text: m.diagnosis_stick_ok({ name }) };
  }
  if (result.verdict === "no-response") {
    return { severity: "fault", text: m.diagnosis_no_movement({ name }) };
  }
  const reasons = [...restReasons(result), ...reachReasons(result)];
  if (reasons.length === 0) {
    reasons.push(m.diagnosis_stick_no_circle());
  }
  return { severity: "attention", text: `${name}: ${reasons.join("; ")}.` };
};

const triggerFinding = (view: Survey, trigger: TriggerId): Finding => {
  const { max, rest, verdict } = view.report.results.triggers[trigger];
  const name = view.name({ kind: "trigger", trigger });
  if (verdict === "approved") {
    return { severity: "ok", text: m.diagnosis_trigger_ok({ name }) };
  }
  if (verdict === "no-response") {
    return { severity: "fault", text: m.diagnosis_no_movement({ name }) };
  }
  const reasons: string[] = [];
  if (rest > TRIGGER_REST_MAX) {
    reasons.push(m.diagnosis_trigger_rest({ percent: formatPercent(rest) }));
  }
  if (max < TRIGGER_FULL_MIN) {
    reasons.push(m.diagnosis_trigger_short({ percent: formatPercent(max) }));
  }
  return { severity: "attention", text: `${name}: ${reasons.join("; ")}.` };
};

const touchpadFinding = (view: Survey): Finding => {
  const { coverage, verdict } = view.report.results.touchpad;
  const name = view.name({ kind: "touchpad" });
  const percent = formatPercent(coverage);
  if (verdict === "approved") {
    return { severity: "ok", text: m.diagnosis_touchpad_ok({ name, percent }) };
  }
  if (verdict === "no-response") {
    return {
      severity: "fault",
      text: m.diagnosis_touchpad_no_response({ name }),
    };
  }
  return {
    severity: "attention",
    text: m.diagnosis_touchpad_partial({ name, percent }),
  };
};

/** Approved buttons are summed up in one line, so they return null here. */
const stepFinding = (view: Survey, step: Step): Finding | null => {
  if (step.kind === "button") {
    const result = view.report.results.buttons[step.button];
    return isFault(result.verdict)
      ? buttonFinding(view.name(step), result)
      : null;
  }
  if (step.kind === "stick") {
    return stickFinding(view, step.stick);
  }
  return step.kind === "trigger"
    ? triggerFinding(view, step.trigger)
    : touchpadFinding(view);
};

const SEVERITY_ORDER: Severity[] = ["fault", "attention", "ok", "info"];

const listFindings = (view: Survey): Finding[] => {
  const { name, readable, report, unreadable, untested } = view;
  const findings = readable
    .filter((step) => stepVerdict(step, report.results) !== "untested")
    .map((step) => stepFinding(view, step))
    .filter((finding) => finding !== null);

  const buttons = readable.filter((step) => step.kind === "button");
  const count = buttons.filter(
    (step) => stepVerdict(step, report.results) === "approved"
  ).length;
  if (count > 0) {
    findings.push({
      severity: "ok",
      text:
        count === buttons.length
          ? m.diagnosis_buttons_all_ok({ count })
          : m.diagnosis_buttons_some_ok({ count }),
    });
  }
  if (untested.length > 0) {
    findings.push({
      severity: "attention",
      text: m.diagnosis_untested({ names: formatList(untested.map(name)) }),
    });
  }
  if (unreadable.length > 0) {
    findings.push({
      severity: "info",
      text: m.diagnosis_unreadable({ names: formatList(unreadable.map(name)) }),
    });
  }
  return SEVERITY_ORDER.flatMap((severity) =>
    findings.filter((finding) => finding.severity === severity)
  );
};

// DualShock 4 only, from here down to the generic next steps.

/** Looks for one cause behind the buttons that share the film. */
const filmCause = (view: Survey): string | null => {
  const { failedButtons, report } = view;
  const { buttons } = report.results;
  const failed = FILM.filter((button) => failedButtons.includes(button));
  if (failed.length === 0) {
    return null;
  }
  if (failed.length === 1) {
    // "The others answered well" is only true when all of them were tested.
    return FILM.some((button) => buttons[button].verdict === "untested")
      ? null
      : m.diagnosis_cause_film_isolated({
          name: buttonName(failed[0], report.controller.model),
        });
  }
  if (failed.length >= FILM.length - 2) {
    return m.diagnosis_cause_film_all();
  }
  if (failed.every((button) => FILM_LEFT.includes(button))) {
    return m.diagnosis_cause_film_left();
  }
  if (failed.every((button) => FILM_RIGHT.includes(button))) {
    return m.diagnosis_cause_film_right();
  }
  return m.diagnosis_cause_film_shared({ count: failed.length });
};

const stickCause = (view: Survey, stick: StickId): string | null => {
  const { failedButtons, name, report } = view;
  const { verdict } = report.results.sticks[stick];
  if (!isFault(verdict)) {
    return null;
  }
  const button = STICK_CLICKS[stick];
  const stickName = name({ kind: "stick", stick });
  return failedButtons.includes(button)
    ? m.diagnosis_cause_stick_module({
        click: name({ kind: "button", button }),
        stick: stickName,
      })
    : m.diagnosis_cause_stick_wear({ stick: stickName });
};

const touchpadCause = (view: Survey): string | null => {
  const click = view.failedButtons.includes("touchpad");
  const { verdict } = view.report.results.touchpad;
  if (click && verdict === "no-response") {
    return m.diagnosis_cause_touchpad_cable();
  }
  return click || isFault(verdict) ? m.diagnosis_cause_touchpad_board() : null;
};

const listCauses = (view: Survey): string[] => {
  const { failedButtons, name, report } = view;
  const stuck = failedButtons.filter(
    (button) => report.results.buttons[button].stuck
  );
  return [
    filmCause(view),
    stuck.length > 0
      ? m.diagnosis_cause_stuck({
          names: formatList(
            stuck.map((button) => name({ button, kind: "button" }))
          ),
        })
      : null,
    ...STICK_IDS.map((stick) => stickCause(view, stick)),
    touchpadCause(view),
  ].filter((cause) => cause !== null);
};

const dualshock4Steps = (view: Survey): string[] => {
  const { failedButtons, name, report } = view;
  const { sticks, touchpad, triggers } = report.results;
  const steps: string[] = [];
  if (failedButtons.includes("ps")) {
    steps.push(m.diagnosis_next_ps());
  }
  const film = FILM.filter((button) => failedButtons.includes(button));
  const travel = TRIGGER_IDS.some((id) => isFault(triggers[id].verdict));
  if (film.length > 0 || travel) {
    steps.push(
      film.length === 1 && !travel
        ? m.diagnosis_next_open_one({
            name: name({ button: film[0], kind: "button" }),
          })
        : m.diagnosis_next_open_many(),
      m.diagnosis_next_film()
    );
  }
  const modules = STICK_IDS.filter(
    (id) =>
      isFault(sticks[id].verdict) || failedButtons.includes(STICK_CLICKS[id])
  );
  if (modules.length > 0) {
    steps.push(
      m.diagnosis_next_stick({
        names: formatList(
          modules.map((stick) => name({ kind: "stick", stick }))
        ),
      })
    );
  }
  if (failedButtons.includes("touchpad") || isFault(touchpad.verdict)) {
    steps.push(m.diagnosis_next_touchpad());
  }
  return steps;
};

const genericSteps = (): string[] => [
  m.diagnosis_next_other_clean(),
  m.diagnosis_next_other_connection(),
  m.diagnosis_next_other_guide(),
];

const listNextSteps = (view: Survey): string[] => {
  const steps: string[] = [];
  if (view.failed.length > 0) {
    steps.push(
      m.diagnosis_next_retest(),
      ...(isCalibrated(view.report.controller.model)
        ? dualshock4Steps(view)
        : genericSteps())
    );
  }
  if (view.untested.length > 0) {
    steps.push(m.diagnosis_next_untested());
  }
  return steps.length > 0 ? steps : [m.diagnosis_next_none()];
};

export const describeReport = (report: Report): Description => {
  const view = survey(report);
  const calibrated = isCalibrated(report.controller.model);
  return {
    causes: calibrated ? listCauses(view) : [],
    findings: listFindings(view),
    headline: headline(view),
    nextSteps: listNextSteps(view),
    note: calibrated ? null : m.diagnosis_note_reference(),
  };
};

/** Parts to highlight in the drawing: every input with a fault. */
export const suspectParts = (report: Report): PartId[] => [
  ...new Set(
    survey(report)
      .failed.map(stepPart)
      .filter((part) => part !== null)
  ),
];
