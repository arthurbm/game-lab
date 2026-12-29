import type {
  ButtonId,
  Capabilities,
  ControllerFrame,
  ControllerInfo,
  StickId,
  TriggerId,
} from "@lab/controller/contract";

import { m } from "@/paraglide/messages.js";

export type Verdict =
  | "approved"
  | "intermittent"
  | "no-response"
  | "out-of-spec"
  | "untested";

export const VERDICTS = [
  "approved",
  "intermittent",
  "no-response",
  "out-of-spec",
  "untested",
] as const satisfies Verdict[];

/** Getters, so every read follows the current locale. */
export const VERDICT_LABELS: Readonly<Record<Verdict, string>> = {
  get approved() {
    return m.diagnosis_verdict_approved();
  },
  get intermittent() {
    return m.diagnosis_verdict_intermittent();
  },
  get "no-response"() {
    return m.diagnosis_verdict_no_response();
  },
  get "out-of-spec"() {
    return m.diagnosis_verdict_out_of_spec();
  },
  get untested() {
    return m.diagnosis_verdict_untested();
  },
};

export type Step =
  | { kind: "rest" }
  | { kind: "button"; button: ButtonId }
  | { kind: "trigger"; trigger: TriggerId }
  | { kind: "stick"; stick: StickId }
  | { kind: "touchpad" };

export interface ButtonResult {
  verdict: Verdict;
  /** Requests made, and how many were answered in time. */
  asked: number;
  answered: number;
  /** Contact bounces: repeated presses too fast to be a finger. */
  bounces: number;
  /** Read as pressed with nobody touching it, in the rest measurement. */
  stuck: boolean;
}

export interface TriggerResult {
  verdict: Verdict;
  rest: number;
  max: number;
}

export interface StickResult {
  verdict: Verdict;
  /** Mean position and wavering at rest, on the -1 to 1 scale. */
  rest: { x: number; y: number; noise: number };
  range: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface TouchpadResult {
  verdict: Verdict;
  /** Fraction of the touchpad grid covered, from 0 to 1. */
  coverage: number;
}

export interface Results {
  buttons: Record<ButtonId, ButtonResult>;
  triggers: Record<TriggerId, TriggerResult>;
  sticks: Record<StickId, StickResult>;
  touchpad: TouchpadResult;
}

/** Immutable state of the guided test. The engine is pure: no clock, no DOM. */
export interface Session {
  steps: Step[];
  /** Equals steps.length when the test ends. */
  index: number;
  phase: "running" | "paused" | "done";
  /** 0 to 1 within the current step. */
  stepProgress: number;
  /** In button steps: the active request (0, 1, 2) and how much time is left (0 to 1). */
  pulse: { index: number; total: number; timeLeft: number } | null;
  /** true while the engine waits for everything to be released before asking again. */
  waitingRelease: boolean;
  results: Results;
  /** Internal to the engine. The UI does not read it. */
  scratch: unknown;
}

export interface DiagnosisEngine {
  /** Asks only for what `capabilities` can read, unless `steps` says otherwise. */
  createSession: (options?: {
    capabilities?: Capabilities;
    steps?: Step[];
  }) => Session;
  /** Called on every frame. frame.t is its only clock. */
  advance: (session: Session, frame: ControllerFrame) => Session;
  skip: (session: Session) => Session;
  pause: (session: Session) => Session;
  resume: (session: Session) => Session;
  /** Redoes only the given steps and keeps the other results. */
  retest: (session: Session, steps: Step[]) => Session;
  buildReport: (
    session: Session,
    info: ControllerInfo,
    createdAt: Date
  ) => Report;
}

/**
 * The findings on every input of a controller at one date. It holds only what was
 * measured: `describeReport` writes the opinion in the reader's language.
 */
export interface Report {
  schema: 2;
  /** Safe as a file name and in a URL. E.g. "2026-12-28-181530". */
  id: string;
  createdAt: string;
  controller: ControllerInfo;
  results: Results;
}
