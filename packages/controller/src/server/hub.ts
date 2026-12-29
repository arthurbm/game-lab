import { Effect, Stream } from "effect";

import type { StreamEvent } from "../contract";
import { SIMULATED_FAULTS, isSimulatedFault } from "../sources/faults";
import { createSimulatorSource } from "../sources/simulator";
import type { ControllerSource } from "../sources/source";
import { evdevSource } from "./evdev-source";

export interface Subscriber {
  send: (event: StreamEvent) => void;
  close: () => void;
}

const chooseSource = (): ControllerSource => {
  const fault = process.env.LAB_SIMULATOR;
  if (isSimulatedFault(fault)) {
    return createSimulatorSource(fault);
  }
  if (fault) {
    console.warn(
      `[controller] LAB_SIMULATOR="${fault}" does not exist. Use one of: ${SIMULATED_FAULTS.join(", ")}.`
    );
  }
  return evdevSource;
};

/**
 * One reading for every page. It exists only while a page is open: the first one
 * turns it on, the last one turns it off.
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
    this.stopSource ??= this.startSource();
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

  private startSource(): () => void {
    let live = true;
    const cancel = Effect.runCallback(
      Stream.runForEach(chooseSource().events, (event) =>
        Effect.sync(() => {
          if (live) {
            this.publish(event);
          }
        })
      )
    );
    return () => {
      live = false;
      cancel();
    };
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
 * Vite's hot reload evaluates this module again and would forget the previous
 * hub, still reading. The global finds and ends it, and the pages reconnect to
 * the new one.
 */
const registry = globalThis as { __controllerHub?: ControllerHub };
registry.__controllerHub?.dispose();

export const hub = new ControllerHub();
registry.__controllerHub = hub;
