import type { ControllerFrame, ControllerInfo } from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { create } from "zustand";

import {
  advanceDrift,
  finishTurn,
  measureNow,
  startDrift,
} from "@/checks/drift-check";
import type { DriftCheck, StickDrift } from "@/checks/drift-check";
import { advanceSignal, startSignal } from "@/checks/signal-check";
import type { SignalCheck, SignalResult } from "@/checks/signal-check";

/** How many measurements stay on the page to compare with. */
const LOG_SIZE = 5;

interface Entry {
  id: number;
  at: string;
  info: ControllerInfo;
}
export interface DriftEntry extends Entry {
  results: readonly StickDrift[];
}
export interface SignalEntry extends Entry {
  result: SignalResult;
}

export interface Interruption {
  check: "drift" | "signal";
  by: "disconnect" | "hidden";
}

interface ChecksStore {
  /** Only one of the two runs at a time: both read the sticks. */
  drift: DriftCheck | null;
  signal: SignalCheck | null;
  interrupted: Interruption | null;
  /** Newest first. In memory only: reports are the ones that are kept. */
  driftLog: readonly DriftEntry[];
  signalLog: readonly SignalEntry[];
  feed: (frame: ControllerFrame) => void;
  startDrift: () => void;
  /** Measures the rest without waiting for the sticks to be moved. */
  measureNow: () => void;
  finishTurn: () => void;
  startSignal: () => void;
  /** Another controller: nothing on the plates is about it. The log stays. */
  startOver: () => void;
  /** Gives up on what is running. Finished results stay. */
  cancel: () => void;
  interrupt: (by: Interruption["by"]) => void;
}

const connectedInfo = () => {
  const { connection } = useControllerStore.getState();
  return connection.status === "connected" ? connection.info : null;
};

const newest = <T extends Entry>(log: readonly T[], entry: Omit<T, "id">) =>
  [{ ...entry, id: (log[0]?.id ?? 0) + 1 } as T, ...log].slice(0, LOG_SIZE);

const stopped = <T extends { phase: string }>(check: T | null) =>
  check?.phase === "done" ? check : null;

export const useChecksStore = create<ChecksStore>()((set, get) => {
  const commitDrift = (next: DriftCheck) => {
    const { drift, driftLog } = get();
    if (next === drift) {
      return;
    }
    const info = connectedInfo();
    if (next.results && info) {
      const at = new Date().toISOString();
      set({
        drift: next,
        driftLog: newest(driftLog, { at, info, results: next.results }),
      });
    } else {
      set({ drift: next });
    }
  };

  const commitSignal = (next: SignalCheck) => {
    const { signal, signalLog } = get();
    if (next === signal) {
      return;
    }
    const info = connectedInfo();
    if (next.result && info) {
      const at = new Date().toISOString();
      set({
        signal: next,
        signalLog: newest(signalLog, { at, info, result: next.result }),
      });
    } else {
      set({ signal: next });
    }
  };

  const cancel = () =>
    set(({ drift, signal }) => ({
      drift: stopped(drift),
      signal: stopped(signal),
    }));

  return {
    cancel,
    drift: null,
    driftLog: [],
    feed: (frame) => {
      const { drift, signal } = get();
      if (drift && drift.phase !== "done") {
        commitDrift(advanceDrift(drift, frame));
      }
      if (signal && signal.phase !== "done") {
        commitSignal(advanceSignal(signal, frame));
      }
    },
    finishTurn: () => {
      const { drift } = get();
      if (drift) {
        commitDrift(finishTurn(drift));
      }
    },
    interrupt: (by) => {
      const { drift, signal } = get();
      if (drift && drift.phase !== "done") {
        // The drift check does not count a gap in the readings as time.
        if (by === "disconnect") {
          set({ drift: null, interrupted: { by, check: "drift" } });
        }
      } else if (signal && signal.phase !== "done") {
        set({ interrupted: { by, check: "signal" }, signal: null });
      }
    },
    interrupted: null,
    measureNow: () => {
      const { drift } = get();
      if (drift) {
        commitDrift(measureNow(drift, useControllerStore.getState().frame));
      }
    },
    signal: null,
    signalLog: [],
    startDrift: () => {
      const sticks = connectedInfo()?.capabilities.sticks ?? ["left", "right"];
      if (sticks.length > 0) {
        cancel();
        set({ drift: startDrift(sticks), interrupted: null });
      }
    },
    startOver: () => set({ drift: null, interrupted: null, signal: null }),
    startSignal: () => {
      cancel();
      set({ interrupted: null, signal: startSignal() });
    },
  };
});
