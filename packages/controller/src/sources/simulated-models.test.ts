/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { Effect, Stream } from "effect";

import type { StreamEvent } from "../contract";
import { until } from "../until";
import { createManualSource } from "./manual";
import {
  SIMULATED_MODELS,
  limitFrame,
  simulatedFaults,
  simulatedInfo,
} from "./simulated-models";
import { createSimulatorSource, simulatedFrame } from "./simulator";

describe("simulated models", () => {
  test("a frame never has what the controller lacks", () => {
    for (const model of SIMULATED_MODELS) {
      const { capabilities } = simulatedInfo(model);
      for (let t = 0; t < 10_000; t += 16) {
        const frame = limitFrame(simulatedFrame(t, "none"), capabilities);
        expect(frame.touches.length > 0 && !capabilities.touchpad).toBe(false);
        expect(
          frame.buttons.touchpad && !capabilities.buttons.includes("touchpad")
        ).toBe(false);
        if (!capabilities.analogTriggers) {
          expect([0, 1]).toContain(frame.triggers.r2);
        }
      }
    }
  });

  test("a plain button cannot be a trigger stuck partway", () => {
    expect(
      simulatedFaults(simulatedInfo("switch-pro").capabilities)
    ).not.toContain("sticky-trigger");
    expect(simulatedFaults(simulatedInfo("xbox-one").capabilities)).toContain(
      "sticky-trigger"
    );
  });

  test("changing the model connects another controller", async () => {
    const source = createManualSource();
    const events: StreamEvent[] = [];
    const stop = Effect.runCallback(
      Stream.runForEach(source.events, (event) =>
        Effect.sync(() => events.push(event))
      )
    );
    const models = () =>
      events.flatMap((event) =>
        event.type === "connected" ? [event.info.model] : []
      );
    await until(() => models().length === 1);
    source.setModel("switch-pro");
    await until(() => models().length === 2);
    source.setModel("switch-pro");
    source.press("cross", true);
    await until(() => {
      const last = events.at(-1);
      return last?.type === "frame" && last.frame.buttons.cross;
    });
    stop();
    expect(models()).toEqual(["dualshock4", "switch-pro"]);
  });

  test("a simulation changes controller and fault in place, from zero", async () => {
    const source = createSimulatorSource("none", "dualshock4");
    const events: StreamEvent[] = [];
    const stop = Effect.runCallback(
      Stream.runForEach(source.events, (event) =>
        Effect.sync(() => events.push(event))
      )
    );
    const last = () => {
      const event = events.at(-1);
      return event?.type === "frame" ? event.frame : null;
    };
    await until(() => last() !== null);
    source.set("stick-drift", "xbox-one");
    const before = events.length;
    await until(() => (last()?.sticks.left.x ?? 0) > 0.1);
    stop();
    const after = events.slice(before);
    expect(after[0]).toMatchObject({
      info: { model: "xbox-one", source: "simulator" },
      type: "connected",
    });
    expect(last()?.presses.cross).toBe(0);
  });
});
