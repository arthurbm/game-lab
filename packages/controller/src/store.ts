import { create } from "zustand";

import { emptyFrame } from "./contract";
import type { ControllerFrame, ControllerInfo, StreamEvent } from "./contract";

export type ConnectionState =
  | { status: "connecting" }
  | { status: "connected"; info: ControllerInfo }
  | {
      status: "disconnected";
      reason: "not-found" | "unplugged" | "no-permission" | "server";
    };

interface ControllerStore {
  connection: ConnectionState;
  /**
   * Muda dezenas de vezes por segundo. No 3D, leia com
   * `useControllerStore.getState().frame` dentro de useFrame. Em React,
   * selecione só o valor de que precisa, nunca o frame inteiro.
   */
  frame: ControllerFrame;
  apply: (event: StreamEvent) => void;
  setConnection: (connection: ConnectionState) => void;
}

export const useControllerStore = create<ControllerStore>()((set) => ({
  connection: { status: "connecting" },
  frame: emptyFrame(),
  apply: (event) => {
    if (event.type === "frame") {
      set({ frame: event.frame });
    } else if (event.type === "connected") {
      set({ connection: { status: "connected", info: event.info } });
    } else {
      set({
        connection: { status: "disconnected", reason: event.reason },
        frame: emptyFrame(),
      });
    }
  },
  setConnection: (connection) => set({ connection }),
}));
