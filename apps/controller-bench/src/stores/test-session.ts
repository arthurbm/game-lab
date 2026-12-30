import { BUTTONS } from "@lab/controller/contract";
import type {
  ButtonId,
  ControllerFrame,
  ControllerInfo,
} from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { Effect } from "effect";
import { create } from "zustand";

import type { Report, Session, Step, Verdict } from "@/diagnosis/contract";
import { engine } from "@/diagnosis/engine";
import { stepsToRedo } from "@/diagnosis/steps";
import { stepVerdict } from "@/lib/parts";
import type { ReportProblem } from "@/reports/problem";
import { reportStore } from "@/reports/storage";

/** Holding a button for this long redoes what was not approved. */
export const HOLD_MS = 1500;
/** A button still down after this is stuck: the test goes on and reports it. */
const STUCK_MS = 3000;

type Action = "start" | "resume" | "retest";

type Saving =
  | { status: "saving" }
  | { status: "saved" }
  /** From a simulated controller: shown, never kept. */
  | { status: "simulated" }
  | { status: "error"; problem: ReportProblem };

interface TestStore {
  /**
   * "armed": a button asked for the action and is still down. The test only moves
   * once it is released, or it would count as stuck in the rest measurement.
   */
  stage: "idle" | "armed" | "running" | "paused" | "done";
  armed: { action: Action; button: ButtonId; since: number } | null;
  session: Session | null;
  pausedBy: "disconnect" | "user" | null;
  /** Last finished step, for the stamp. */
  stamped: { count: number; step: Step; verdict: Verdict } | null;
  /** Closed requests of the current button: answered or not. */
  marks: boolean[];
  hold: { button: ButtonId; since: number; progress: number } | null;
  info: ControllerInfo | null;
  report: Report | null;
  saving: Saving | null;
  feed: (frame: ControllerFrame, previous: ControllerFrame) => void;
  run: (action: Action) => void;
  pause: (by: "disconnect" | "user") => void;
  skip: () => void;
  save: () => Promise<void>;
  reset: () => void;
}

/** A button that just went down. A frame with t zero is a source just opened. */
const pressed = (frame: ControllerFrame, previous: ControllerFrame) => {
  if (previous.t === 0) {
    return null;
  }
  return BUTTONS.find((b) => frame.presses[b] > previous.presses[b]) ?? null;
};

/** A simulated controller presses by itself: that is not the visitor asking. */
const isSimulated = () => {
  const { connection } = useControllerStore.getState();
  return (
    connection.status === "connected" && connection.info.source === "simulator"
  );
};

/** Different hardware or a different source means different steps and results. */
export const sameController = (a: ControllerInfo | null, b: ControllerInfo) =>
  a?.model === b.model && a.source === b.source;

const pendingSteps = ({
  session,
  info,
}: Pick<TestStore, "info" | "session">) =>
  session && info ? stepsToRedo(session.results, info.capabilities) : [];

const INITIAL = {
  stage: "idle",
  armed: null,
  session: null,
  pausedBy: null,
  stamped: null,
  marks: [],
  hold: null,
  info: null,
  report: null,
  saving: null,
} satisfies Partial<TestStore>;

export const useTestStore = create<TestStore>()((set, get) => {
  const finish = (session: Session) => {
    const { info } = get();
    const report = info && engine.buildReport(session, info, new Date());
    set({ stage: "done", session, hold: null, report });
    void get().save();
  };

  /** Applies the new engine state and stamps the step that ended. */
  const commit = (session: Session, next: Session) => {
    if (next === session) {
      return;
    }
    if (next.index !== session.index || next.phase === "done") {
      const step = session.steps[session.index];
      set((state) => ({
        marks: [],
        stamped: {
          count: (state.stamped?.count ?? 0) + 1,
          step,
          verdict: stepVerdict(step, next.results),
        },
      }));
    }
    if (next.phase === "done") {
      finish(next);
    } else {
      set({ session: next });
    }
  };

  /** After the test, holding any button asks for a retest. */
  const followHold = (frame: ControllerFrame, button: ButtonId | null) => {
    const { hold } = get();
    if (pendingSteps(get()).length === 0) {
      return;
    }
    if (!hold || !frame.buttons[hold.button]) {
      if (button || hold) {
        set({ hold: button && { button, progress: 0, since: frame.t } });
      }
      return;
    }
    const progress = (frame.t - hold.since) / HOLD_MS;
    if (progress < 1) {
      set({ hold: { ...hold, progress } });
      return;
    }
    set({
      armed: { action: "retest", button: hold.button, since: frame.t },
      hold: null,
      stage: "armed",
    });
  };

  return {
    ...INITIAL,
    feed: (frame, previous) => {
      const { stage, armed, session } = get();
      const button = isSimulated() ? null : pressed(frame, previous);
      switch (stage) {
        case "running": {
          if (session) {
            const next = engine.advance(session, frame);
            // The request closed: by a press or by the deadline?
            const step = session.steps[session.index];
            if (
              step.kind === "button" &&
              !session.waitingRelease &&
              next.waitingRelease
            ) {
              set({
                marks: [
                  ...get().marks,
                  frame.presses[step.button] > previous.presses[step.button],
                ],
              });
            }
            commit(session, next);
          }
          return;
        }
        case "idle": {
          if (button) {
            set({
              stage: "armed",
              armed: { action: "start", button, since: frame.t },
            });
          }
          return;
        }
        case "paused": {
          if (button) {
            set({
              stage: "armed",
              armed: { action: "resume", button, since: frame.t },
            });
          }
          return;
        }
        case "armed": {
          if (
            armed &&
            (!frame.buttons[armed.button] || frame.t - armed.since > STUCK_MS)
          ) {
            get().run(armed.action);
          }
          return;
        }
        // "done"
        default: {
          followHold(frame, button);
        }
      }
    },
    run: (action) => {
      const { session } = get();
      const { connection } = useControllerStore.getState();
      if (connection.status !== "connected") {
        return;
      }
      const running = {
        stage: "running",
        armed: null,
        hold: null,
        pausedBy: null,
        info: connection.info,
      } as const;
      // Another controller cannot continue this test: it starts its own.
      const continues = sameController(get().info, connection.info);
      if (action === "resume" && session && continues) {
        set({ ...running, session: engine.resume(session) });
      } else if (action === "retest" && session && continues) {
        const steps = pendingSteps(get());
        set({
          ...running,
          stamped: null,
          marks: [],
          report: null,
          saving: null,
          session: engine.retest(session, steps),
        });
      } else {
        const { capabilities } = connection.info;
        set({
          ...INITIAL,
          ...running,
          session: engine.createSession({ capabilities }),
        });
      }
    },
    pause: (by) => {
      const { stage, session, armed } = get();
      if (stage === "running" && session) {
        set({ stage: "paused", pausedBy: by, session: engine.pause(session) });
      } else if (stage === "armed" && armed) {
        // It had not started yet: back to the screen it came from.
        set({
          armed: null,
          stage: { start: "idle", resume: "paused", retest: "done" }[
            armed.action
          ] as TestStore["stage"],
        });
      }
    },
    skip: () => {
      const { stage, session } = get();
      if (stage === "running" && session) {
        commit(session, engine.skip(session));
      }
    },
    save: async () => {
      const { report } = get();
      if (!report) {
        return;
      }
      if (report.controller.source === "simulator") {
        set({ saving: { status: "simulated" } });
        return;
      }
      set({ saving: { status: "saving" } });
      const saving = await Effect.runPromise(
        Effect.match(reportStore().save(report), {
          onFailure: ({ reason }): Saving => ({
            problem: reason,
            status: "error",
          }),
          onSuccess: (): Saving => ({ status: "saved" }),
        })
      );
      if (get().report === report) {
        set({ saving });
      }
    },
    reset: () => set(INITIAL),
  };
});
