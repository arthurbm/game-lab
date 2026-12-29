import { beforeEach, describe, expect, test } from "bun:test";

import { FULL_DUALSHOCK4, emptyFrame } from "@lab/controller/contract";
import type { SourceId } from "@lab/controller/contract";
import { SIMULATED_INFO } from "@lab/controller/sources/simulator";
import { useControllerStore } from "@lab/controller/store";

import { HOLD_MS, useTestStore } from "./test-session";

const FRAME_MS = 20;

/** Sends frames with `cross` down or up and returns when they end. */
const play = (from: number, frames: { down: boolean; ms: number }[]) => {
  let t = from;
  let previous = useControllerStore.getState().frame;
  for (const { down, ms } of frames) {
    for (let elapsed = 0; elapsed < ms; elapsed += FRAME_MS) {
      t += FRAME_MS;
      const frame = emptyFrame();
      frame.t = t;
      frame.buttons.cross = down;
      const pressing = down && !previous.buttons.cross;
      frame.presses.cross = previous.presses.cross + (pressing ? 1 : 0);
      useControllerStore.setState({ frame });
      useTestStore.getState().feed(frame, previous);
      previous = frame;
    }
  }
  return t;
};

const TAP = [
  { down: false, ms: 100 },
  { down: true, ms: 160 },
  { down: false, ms: 100 },
];

const connect = (source: SourceId) =>
  useControllerStore.setState({
    connection: {
      info: { ...SIMULATED_INFO, capabilities: FULL_DUALSHOCK4, source },
      status: "connected",
    },
    frame: emptyFrame(),
  });

const { getState } = useTestStore;

const finish = () => {
  while (getState().stage === "running") {
    getState().skip();
  }
};

beforeEach(() => getState().reset());

describe("a simulated controller", () => {
  beforeEach(() => connect("simulator"));

  test("does not start the test by pressing", () => {
    play(0, [...TAP, ...TAP]);
    expect(getState().stage).toBe("idle");
    getState().run("start");
    expect(getState().stage).toBe("running");
  });

  test("does not end the pause by pressing", () => {
    getState().run("start");
    getState().pause("user");
    play(1000, [...TAP, ...TAP, ...TAP]);
    expect(getState().stage).toBe("paused");
    getState().run("resume");
    expect(getState().stage).toBe("running");
  });

  test("does not redo the test by holding", () => {
    getState().run("start");
    finish();
    play(1000, [
      { down: false, ms: 100 },
      { down: true, ms: HOLD_MS * 2 },
    ]);
    expect(getState()).toMatchObject({ hold: null, stage: "done" });
    getState().run("retest");
    expect(getState().stage).toBe("running");
  });

  test("still answers the requests of the test", () => {
    getState().run("start");
    getState().skip();
    play(1000, [{ down: false, ms: 400 }, ...TAP]);
    expect(getState().marks).toEqual([true]);
  });
});

describe("a real controller", () => {
  beforeEach(() => connect("gamepad"));

  test("starts and resumes with a press, on release", () => {
    const t = play(0, TAP.slice(0, 2));
    expect(getState().stage).toBe("armed");
    const after = play(t, [{ down: false, ms: 40 }]);
    expect(getState().stage).toBe("running");
    getState().pause("user");
    play(after, TAP);
    expect(getState().stage).toBe("running");
  });
});
