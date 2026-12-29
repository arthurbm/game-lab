import { describe, expect, test } from "bun:test";

import { emptyFrame } from "@lab/controller/contract";

import { LiveInput } from "./live-input";

const DT = 1 / 60;

describe("LiveInput", () => {
  test("a tap shorter than one frame still sinks and lights the button", () => {
    const input = new LiveInput();
    const frame = emptyFrame();
    input.update(frame, DT);
    expect(input.buttons.cross.glow).toBe(0);

    // Down and up between two frames: only the counter tells the story.
    frame.presses.cross = 1;
    input.update(frame, DT);
    input.update(frame, DT);
    expect(input.buttons.cross.glow).toBe(1);
    expect(input.buttons.cross.depth).toBeGreaterThan(0.5);

    for (let i = 0; i < 90; i += 1) {
      input.update(frame, DT);
    }
    expect(input.buttons.cross.glow).toBe(0);
    expect(input.buttons.cross.depth).toBeLessThan(0.01);
  });

  test("an old or reset counter does not count as a tap", () => {
    const input = new LiveInput();
    const frame = emptyFrame();
    frame.presses.ps = 12;
    input.update(frame, DT);
    expect(input.buttons.ps.glow).toBe(0);
    input.update(emptyFrame(), DT);
    expect(input.buttons.ps.glow).toBe(0);
  });

  test("the trail follows the finger and fades after it leaves", () => {
    const input = new LiveInput();
    const frame = emptyFrame();
    for (let i = 0; i < 10; i += 1) {
      frame.touches = [{ id: 7, x: i / 20, y: 0.5 }];
      input.update(frame, DT);
    }
    const [finger] = input.fingers;
    expect(finger.trail.length).toBeGreaterThan(4);
    expect(finger.trail[0].x).toBeCloseTo(0.45);
    frame.touches = [];
    for (let i = 0; i < 90; i += 1) {
      input.update(frame, DT);
    }
    expect(finger.strength).toBeLessThan(0.01);
    expect(finger.trail.length).toBe(1);
  });
});
