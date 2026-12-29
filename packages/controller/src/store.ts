import { create } from "zustand";

import { emptyFrame } from "./contract";
import type {
  ControllerFrame,
  ControllerInfo,
  DisconnectReason,
  StreamEvent,
} from "./contract";

export type ConnectionState =
  | { status: "connecting" }
  | { status: "connected"; info: ControllerInfo }
  | { status: "disconnected"; reason: DisconnectReason };

interface ControllerStore {
  connection: ConnectionState;
  /**
   * Changes dozens of times per second. In 3D, read it with
   * `useControllerStore.getState().frame` inside useFrame. In React, select only
   * the value you need, never the whole frame.
   */
  frame: ControllerFrame;
  apply: (event: StreamEvent) => void;
  setConnection: (connection: ConnectionState) => void;
}

export const useControllerStore = create<ControllerStore>()((set) => ({
  apply: (event) => {
    if (event.type === "frame") {
      set({ frame: event.frame });
    } else if (event.type === "connected") {
      set({ connection: { info: event.info, status: "connected" } });
    } else {
      set({
        connection: { reason: event.reason, status: "disconnected" },
        frame: emptyFrame(),
      });
    }
  },
  connection: { status: "connecting" },
  frame: emptyFrame(),
  setConnection: (connection) => set({ connection }),
}));
