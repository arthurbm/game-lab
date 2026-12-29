/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { Effect, Queue, Stream } from "effect";

import { emptyFrame } from "./contract";
import type { SourceId, StreamEvent } from "./contract";
import { SourceManager } from "./manager";
import { SIMULATED_INFO } from "./sources/simulator";
import type { ControllerSource } from "./sources/source";

/** A source the test speaks for. */
class FakeSource implements ControllerSource {
  readonly id: SourceId;
  opened = 0;
  running = 0;
  private emit: ((event: StreamEvent) => void) | null = null;

  constructor(id: SourceId) {
    this.id = id;
  }

  readonly events = Stream.callback<StreamEvent>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        this.opened += 1;
        this.running += 1;
        this.emit = (event) => Queue.offerUnsafe(queue, event);
      }),
      () =>
        Effect.sync(() => {
          this.running -= 1;
        })
    )
  );

  async send(event: StreamEvent) {
    this.emit?.(event);
    await Bun.sleep(1);
  }

  connect() {
    const info = { ...SIMULATED_INFO, source: this.id };
    return this.send({ info, type: "connected" });
  }

  disconnect(reason: "not-found" | "unplugged" | "no-permission") {
    return this.send({ reason, type: "disconnected" });
  }

  frame(t: number) {
    return this.send({ frame: { ...emptyFrame(), t }, type: "frame" });
  }
}

const setUp = async () => {
  const log: string[] = [];
  const webhid = new FakeSource("webhid");
  const gamepad = new FakeSource("gamepad");
  const manager = new SourceManager([webhid, gamepad], {
    apply: (event) => {
      if (event.type === "connected") {
        log.push(event.info.source);
      } else {
        log.push(event.type === "frame" ? `${event.frame.t}` : event.reason);
      }
    },
    reset: () => log.push("reset"),
  });
  manager.start();
  await Bun.sleep(1);
  return { gamepad, log, manager, webhid };
};

describe("source manager", () => {
  test("upgrades to the better source and never mixes the two", async () => {
    const { gamepad, webhid, log } = await setUp();
    await gamepad.connect();
    await gamepad.frame(1);
    expect(webhid.running).toBe(1);
    await webhid.connect();
    expect(gamepad.running).toBe(0);
    await gamepad.frame(2);
    await webhid.frame(3);
    expect(log).toEqual(["gamepad", "1", "webhid", "3"]);
  });

  test("falls back when the better source loses its controller", async () => {
    const { gamepad, webhid, log } = await setUp();
    await webhid.connect();
    await webhid.disconnect("unplugged");
    expect(gamepad.running).toBe(1);
    await gamepad.disconnect("not-found");
    // The most useful reason stays, and is said only once.
    expect(log).toEqual(["webhid", "unplugged"]);
    await gamepad.connect();
    expect(log.at(-1)).toBe("gamepad");
  });

  test("a source without a controller does not disturb the one in use", async () => {
    const { gamepad, webhid, log } = await setUp();
    await gamepad.connect();
    await webhid.disconnect("no-permission");
    expect(log).toEqual(["gamepad"]);
    await gamepad.disconnect("unplugged");
    expect(log).toEqual(["gamepad", "no-permission"]);
  });

  test("forces a source and comes back", async () => {
    const { gamepad, webhid, log, manager } = await setUp();
    const simulator = new FakeSource("simulator");
    await gamepad.connect();
    manager.force(simulator);
    await Bun.sleep(1);
    expect([gamepad.running, webhid.running, simulator.running]).toEqual([
      0, 0, 1,
    ]);
    await simulator.connect();
    manager.release();
    await Bun.sleep(1);
    expect([gamepad.running, webhid.running, simulator.running]).toEqual([
      1, 1, 0,
    ]);
    expect(log).toEqual(["gamepad", "reset", "simulator", "reset"]);
  });

  test("a forced source is remembered while the page is stopped", async () => {
    const { gamepad, manager } = await setUp();
    const simulator = new FakeSource("simulator");
    manager.stop();
    manager.force(simulator);
    expect(simulator.opened).toBe(0);
    manager.start();
    await Bun.sleep(1);
    expect(simulator.running).toBe(1);
    expect(gamepad.running).toBe(0);
    manager.stop();
    await Bun.sleep(1);
    expect(simulator.running).toBe(0);
  });

  test("restart opens the source again, only if it was running", async () => {
    const { gamepad, webhid, manager } = await setUp();
    manager.restart(webhid);
    await webhid.connect();
    expect(webhid.opened).toBe(2);
    manager.restart(gamepad);
    expect(gamepad.opened).toBe(1);
  });
});
