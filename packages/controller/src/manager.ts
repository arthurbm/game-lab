/**
 * Decides which source feeds the store. One source at a time: a frame never
 * mixes two readings of the same controller.
 *
 * In automatic mode the sources are ranked. Those below the one in use are
 * stopped, and those above keep waiting for their controller, so granting
 * WebHID upgrades a "gamepad" reading by itself.
 */

import { Cause, Effect, Exit, Stream } from "effect";

import type { DisconnectReason, StreamEvent } from "./contract";
import type { ControllerSource, Rumbler } from "./sources/source";

/** The most useful explanation first, when several sources have none to read. */
const REASONS: readonly DisconnectReason[] = [
  "server",
  "no-permission",
  "unplugged",
  "not-found",
];

export interface ManagerOutput {
  apply: (event: StreamEvent) => void;
  /** Back to "looking for a controller", with an empty frame. */
  reset: () => void;
}

export class SourceManager {
  private readonly ranked: readonly ControllerSource[];
  private readonly output: ManagerOutput;
  private readonly running = new Map<ControllerSource, () => void>();
  private readonly reasons = new Map<ControllerSource, DisconnectReason>();
  private started = false;
  private forced: ControllerSource | null = null;
  private active: ControllerSource | null = null;
  private lastReason: DisconnectReason | null = null;

  /** `ranked` goes from the most to the least preferred. */
  constructor(ranked: readonly ControllerSource[], output: ManagerOutput) {
    this.ranked = ranked;
    this.output = output;
  }

  start() {
    if (!this.started) {
      this.started = true;
      this.runCandidates();
    }
  }

  stop() {
    this.started = false;
    this.clear();
  }

  /** Reads only from `source` until `release`. Remembered while stopped. */
  force(source: ControllerSource) {
    this.switchTo(source);
  }

  /** Back to choosing automatically. */
  release() {
    if (this.forced) {
      this.switchTo(null);
    }
  }

  /** Starts a waiting or active source over, for example with a new permission. */
  restart(source: ControllerSource) {
    if (!this.running.has(source)) {
      return;
    }
    this.halt(source);
    if (this.active === source) {
      this.active = null;
    }
    this.run(source);
  }

  rumbler(): Rumbler | null {
    return this.active?.rumbler?.() ?? null;
  }

  private switchTo(forced: ControllerSource | null) {
    this.clear();
    this.forced = forced;
    if (this.started) {
      this.runCandidates();
    }
  }

  private clear() {
    for (const source of this.running.keys()) {
      this.halt(source);
    }
    this.active = null;
    this.lastReason = null;
    this.output.reset();
  }

  private candidates(): readonly ControllerSource[] {
    return this.forced ? [this.forced] : this.ranked;
  }

  private runCandidates() {
    for (const source of this.candidates()) {
      // One of them may connect right away and make the rest unnecessary.
      if (this.active) {
        return;
      }
      this.run(source);
    }
  }

  private run(source: ControllerSource) {
    if (this.running.has(source)) {
      return;
    }
    let live = true;
    let cancel: (() => void) | null = null;
    // Set first: the source may emit before runCallback returns.
    this.running.set(source, () => {
      live = false;
      cancel?.();
    });
    const reading = Stream.runForEach(source.events, (event) =>
      Effect.sync(() => {
        if (live) {
          this.receive(source, event);
        }
      })
    );
    cancel = Effect.runCallback(reading, {
      onExit: (exit) => {
        if (live && Exit.isFailure(exit)) {
          console.error(
            `[controller] the "${source.id}" source failed:`,
            Cause.pretty(exit.cause)
          );
          this.receive(source, { reason: "not-found", type: "disconnected" });
        }
      },
    });
    if (!live) {
      cancel();
    }
  }

  private halt(source: ControllerSource) {
    const stop = this.running.get(source);
    this.running.delete(source);
    this.reasons.delete(source);
    stop?.();
  }

  private receive(source: ControllerSource, event: StreamEvent) {
    if (event.type === "disconnected") {
      this.reasons.set(source, event.reason);
      if (this.active === source) {
        this.active = null;
      }
      if (!this.active) {
        this.runCandidates();
        this.reportReason();
      }
      return;
    }
    if (event.type === "connected") {
      this.reasons.delete(source);
      this.lastReason = null;
      this.active = source;
      const candidates = this.candidates();
      for (const lower of candidates.slice(candidates.indexOf(source) + 1)) {
        this.halt(lower);
      }
    }
    if (this.active === source) {
      this.output.apply(event);
    }
  }

  private reportReason() {
    if (this.active) {
      return;
    }
    const known = new Set(this.reasons.values());
    const reason = REASONS.find((candidate) => known.has(candidate));
    if (reason && reason !== this.lastReason) {
      this.lastReason = reason;
      this.output.apply({ reason, type: "disconnected" });
    }
  }
}
