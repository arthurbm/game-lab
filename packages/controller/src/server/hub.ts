/// <reference types="bun" />
import { fileURLToPath } from "node:url";

import type { StreamEvent } from "../contract";
import { startSimulator } from "./simulator";

export interface Subscriber {
  send: (event: StreamEvent) => void;
  close: () => void;
}

const WORKER_RESTART_MS = 1000;
const WORKER_STOP_TIMEOUT_MS = 2000;

/** A partir da raiz do projeto, porque o Vite não empacota este arquivo. */
const WORKER_PATH = fileURLToPath(new URL("evdev-worker.ts", import.meta.url));

const startEvdev = (emit: (event: StreamEvent) => void): (() => void) => {
  let stopped = false;
  let worker: Worker | null = null;
  let restart: ReturnType<typeof setTimeout> | undefined;

  const launch = () => {
    const current = new Worker(WORKER_PATH);
    worker = current;
    current.onmessage = (message: MessageEvent<StreamEvent>) => {
      if (!stopped) {
        emit(message.data);
      }
    };
    current.onerror = (event) => {
      event.preventDefault();
      if (stopped || worker !== current) {
        return;
      }
      worker = null;
      current.terminate();
      console.error("[controle] a leitura falhou, reiniciando:", event.message);
      emit({ type: "disconnected", reason: "not-found" });
      restart = setTimeout(launch, WORKER_RESTART_MS);
    };
  };
  launch();

  return () => {
    stopped = true;
    clearTimeout(restart);
    const current = worker;
    if (!current) {
      return;
    }
    // O próprio worker fecha os nós, e com isso devolve o touchpad ao desktop.
    current.postMessage("stop");
    const force = setTimeout(() => current.terminate(), WORKER_STOP_TIMEOUT_MS);
    current.addEventListener("close", () => clearTimeout(force));
  };
};

const startSource = (emit: (event: StreamEvent) => void): (() => void) => {
  const mode = process.env.LAB_SIMULADOR;
  if (mode === "1" || mode === "ps-morto") {
    return startSimulator(mode, emit);
  }
  if (mode && mode !== "0") {
    console.warn(
      `[controle] LAB_SIMULADOR="${mode}" não existe. Use "1" ou "ps-morto".`
    );
  }
  return startEvdev(emit);
};

/**
 * Uma leitura para todas as páginas. Ela existe só enquanto há página aberta:
 * a primeira a liga, a última a desliga.
 */
class ControllerHub {
  private readonly subscribers = new Set<Subscriber>();
  private stopSource: (() => void) | null = null;
  private status: StreamEvent | null = null;
  private frame: StreamEvent | null = null;

  subscribe(subscriber: Subscriber): () => void {
    this.subscribers.add(subscriber);
    if (this.status) {
      subscriber.send(this.status);
    }
    if (this.frame) {
      subscriber.send(this.frame);
    }
    this.stopSource ??= startSource((event) => this.publish(event));
    return () => {
      if (this.subscribers.delete(subscriber) && this.subscribers.size === 0) {
        this.stop();
      }
    };
  }

  dispose() {
    const open = [...this.subscribers];
    this.subscribers.clear();
    this.stop();
    for (const subscriber of open) {
      subscriber.close();
    }
  }

  private publish(event: StreamEvent) {
    if (event.type === "frame") {
      this.frame = event;
    } else {
      this.status = event;
      if (event.type === "disconnected") {
        this.frame = null;
      }
    }
    for (const subscriber of this.subscribers) {
      subscriber.send(event);
    }
  }

  private stop() {
    this.stopSource?.();
    this.stopSource = null;
    this.status = null;
    this.frame = null;
  }
}

/**
 * O hot reload do Vite reavalia este módulo e esqueceria o hub anterior ainda
 * lendo. O global o encontra e encerra, e as páginas reconectam no novo.
 */
const registry = globalThis as { __controllerHub?: ControllerHub };
registry.__controllerHub?.dispose();

export const hub = (registry.__controllerHub = new ControllerHub());
