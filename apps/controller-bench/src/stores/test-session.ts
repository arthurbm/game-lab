import { BUTTONS } from "@lab/controller/contract";
import type {
  ButtonId,
  ControllerFrame,
  ControllerInfo,
} from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { create } from "zustand";

import type { Report, Session, Step, Verdict } from "@/diagnosis/contract";
import { engine } from "@/diagnosis/engine";
import { failedSteps, stepVerdict } from "@/lib/parts";
import { saveReport } from "@/reports/functions";

/** Segurar por este tempo refaz os reprovados. */
export const HOLD_MS = 1500;
/** Um botão que não solta depois disso está preso: o teste segue e acusa. */
const STUCK_MS = 3000;

type Action = "start" | "resume" | "retest";

interface TestStore {
  /**
   * "armed": um botão pediu a ação e ainda está apertado. O teste só anda
   * quando ele soltar, senão contaria como botão preso no repouso.
   */
  stage: "idle" | "armed" | "running" | "paused" | "done";
  armed: { action: Action; button: ButtonId; since: number } | null;
  session: Session | null;
  pausedBy: "disconnect" | "user" | null;
  /** Último passo concluído, para bater o carimbo. */
  stamped: { count: number; step: Step; verdict: Verdict } | null;
  /** Pedidos já encerrados do botão atual: atendido ou não. */
  marks: boolean[];
  hold: { button: ButtonId; since: number; progress: number } | null;
  info: ControllerInfo | null;
  report: Report | null;
  saving: "saving" | "saved" | "error" | null;
  feed: (frame: ControllerFrame, previous: ControllerFrame) => void;
  run: (action: Action) => void;
  pause: (by: "disconnect" | "user") => void;
  skip: () => void;
  save: () => Promise<void>;
  reset: () => void;
}

/** Botão que acabou de descer. Quadro com t zero é leitura recém-aberta. */
const pressed = (frame: ControllerFrame, previous: ControllerFrame) => {
  if (previous.t === 0) {
    return null;
  }
  return BUTTONS.find((b) => frame.presses[b] > previous.presses[b]) ?? null;
};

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

  /** Aplica o novo estado do motor e carimba o passo que terminou. */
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

  return {
    ...INITIAL,
    feed: (frame, previous) => {
      const { stage, armed, session, hold } = get();
      const button = pressed(frame, previous);
      switch (stage) {
        case "running": {
          if (session) {
            const next = engine.advance(session, frame);
            // O pedido fechou: foi por aperto ou por prazo?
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
        case "done": {
          if (!session || failedSteps(session.results).length === 0) {
            return;
          }
          if (hold && frame.buttons[hold.button]) {
            const progress = (frame.t - hold.since) / HOLD_MS;
            if (progress >= 1) {
              set({
                stage: "armed",
                hold: null,
                armed: {
                  action: "retest",
                  button: hold.button,
                  since: frame.t,
                },
              });
            } else {
              set({ hold: { ...hold, progress } });
            }
          } else if (button) {
            set({ hold: { button, since: frame.t, progress: 0 } });
          } else if (hold) {
            set({ hold: null });
          }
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
      if (action === "resume" && session) {
        set({ ...running, session: engine.resume(session) });
      } else if (action === "retest" && session) {
        set({
          ...running,
          stamped: null,
          marks: [],
          report: null,
          saving: null,
          session: engine.retest(session, failedSteps(session.results)),
        });
      } else {
        set({ ...INITIAL, ...running, session: engine.createSession() });
      }
    },
    pause: (by) => {
      const { stage, session, armed } = get();
      if (stage === "running" && session) {
        set({ stage: "paused", pausedBy: by, session: engine.pause(session) });
      } else if (stage === "armed" && armed)
      // Ainda não tinha começado: volta para a tela de onde saiu.
      {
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
      set({ saving: "saving" });
      try {
        await saveReport({ data: report });
        if (get().report === report) {
          set({ saving: "saved" });
        }
      } catch {
        if (get().report === report) {
          set({ saving: "error" });
        }
      }
    },
    reset: () => set(INITIAL),
  };
});
