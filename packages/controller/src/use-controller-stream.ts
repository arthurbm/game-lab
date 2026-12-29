import { useEffect } from "react";

import { STREAM_PATH, emptyFrame } from "./contract";
import type { StreamEvent } from "./contract";
import { useControllerStore } from "./store";

const RETRY_MS = 1500;

const openStream = (): (() => void) => {
  let source: EventSource | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    source = new EventSource(STREAM_PATH);
    source.onmessage = (message: MessageEvent<string>) => {
      useControllerStore
        .getState()
        .apply(JSON.parse(message.data) as StreamEvent);
    };
    source.onerror = () => {
      useControllerStore.setState({
        connection: { status: "disconnected", reason: "server" },
        frame: emptyFrame(),
      });
      // Queda de conexão: o EventSource tenta sozinho. Resposta de erro: ele
      // desiste, e a nova tentativa é nossa.
      if (source?.readyState !== EventSource.CLOSED) {
        return;
      }
      clearTimeout(retry);
      retry = setTimeout(connect, RETRY_MS);
    };
  };
  connect();

  return () => {
    clearTimeout(retry);
    source?.close();
  };
};

let users = 0;
let close: (() => void) | null = null;

/**
 * Liga a página ao controle e alimenta o useControllerStore. Pode ser usado em
 * mais de um componente: todos dividem uma conexão só.
 */
export const useControllerStream = (): void => {
  useEffect(() => {
    users += 1;
    close ??= openStream();
    return () => {
      users -= 1;
      if (users > 0) {
        return;
      }
      close?.();
      close = null;
      useControllerStore.setState({
        connection: { status: "connecting" },
        frame: emptyFrame(),
      });
    };
  }, []);
};
