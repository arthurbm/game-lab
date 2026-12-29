/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import { BUTTONS, FULL_DUALSHOCK4, emptyFrame } from "@lab/controller/contract";
import type {
  ButtonId,
  Capabilities,
  ControllerFrame,
  ControllerInfo,
  ControllerModel,
} from "@lab/controller/contract";
import { SIMULATED_FAULTS } from "@lab/controller/sources/faults";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import { simulatedFrame } from "@lab/controller/sources/simulator";

import type { PartId } from "@/scene/contract";

import type { Session, Step } from "./contract";
import { suspectParts } from "./describe";
import { engine } from "./engine";
import { stepsFor, unreadableSteps, verdictCounts } from "./steps";

const TICK = 16;
/** What each simulated fault must point to, and nothing else. */
const SUSPECTS: Record<SimulatedFault, PartId[]> = {
  "bouncing-button": ["cross"],
  "dead-ps-button": ["ps"],
  none: [],
  "stick-drift": ["stick-left"],
  "sticky-trigger": ["r2"],
};
const INFO: ControllerInfo = {
  model: "dualshock4",
  source: "simulator",
  capabilities: FULL_DUALSHOCK4,
  name: "Test",
  hardwareVersion: null,
  firmwareVersion: null,
  connection: "usb",
  battery: null,
};
const ps: Step = { kind: "button", button: "ps" };

/** A made-up controller: holds the state and moves the clock. */
class Bench {
  session: Session;
  frame: ControllerFrame = { ...emptyFrame(), t: 1000 };

  constructor(steps?: Step[], capabilities: Capabilities = FULL_DUALSHOCK4) {
    this.session = engine.createSession({ capabilities, steps });
    this.push({}, 0);
  }

  push(change: Partial<ControllerFrame>, dt = TICK) {
    this.frame = { ...this.frame, ...change, t: this.frame.t + dt };
    this.session = engine.advance(this.session, this.frame);
    return this;
  }

  wait(ms: number) {
    for (let t = 0; t < ms; t += TICK) {
      this.push({});
    }
    return this;
  }

  set(button: ButtonId, down: boolean, presses = down ? 1 : 0, dt = TICK) {
    const { frame } = this;
    return this.push(
      {
        buttons: { ...frame.buttons, [button]: down },
        presses: {
          ...frame.presses,
          [button]: frame.presses[button] + presses,
        },
      },
      dt
    );
  }

  tap(button: ButtonId) {
    return this.set(button, true).wait(100).set(button, false).wait(250);
  }

  stick(x: number, y: number) {
    return this.push({ sticks: { ...this.frame.sticks, left: { x, y } } });
  }

  circle(radius: number, laps = 2.2) {
    for (let i = 0; i <= laps * 60; i += 1) {
      const angle = (i / 60) * 2 * Math.PI;
      this.stick(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    return this;
  }

  get button() {
    return this.session.results.buttons;
  }
}

/** A trigger released slowly, crossing its own threshold twice. */
const flicker = (analogTriggers: boolean) => {
  const bench = new Bench([{ kind: "button", button: "l2" }], {
    ...FULL_DUALSHOCK4,
    analogTriggers,
  }).wait(200);
  for (let i = 0; i < 3; i += 1) {
    bench.set("l2", true, 2).wait(100).set("l2", false).wait(250);
  }
  return bench.button.l2.verdict;
};

describe("buttons", () => {
  test("3 of 3 is approved", () => {
    const bench = new Bench([ps]).wait(200);
    expect(bench.session.pulse).toMatchObject({ index: 0, total: 3 });
    expect(bench.session.waitingRelease).toBe(false);
    bench.tap("ps").tap("ps");
    expect(bench.session.pulse?.index).toBe(2);
    expect(bench.session.stepProgress).toBeCloseTo(2 / 3);
    bench.tap("ps");
    expect(bench.session.phase).toBe("done");
    expect(bench.button.ps).toEqual({
      verdict: "approved",
      asked: 3,
      answered: 3,
      bounces: 0,
      stuck: false,
    });
  });

  test("a dead button moves on by itself in about 15 s", () => {
    const bench = new Bench([ps]).wait(14_000);
    expect(bench.session.phase).toBe("running");
    bench.wait(2500);
    expect(bench.session.phase).toBe("done");
    expect(bench.button.ps).toMatchObject({ verdict: "no-response", asked: 3 });
  });

  test("1 of 3 is intermittent", () => {
    const bench = new Bench([ps]).wait(200).tap("ps").wait(11_000);
    expect(bench.button.ps).toMatchObject({
      verdict: "intermittent",
      answered: 1,
    });
  });

  test("another button does not answer the request", () => {
    const bench = new Bench([ps]).wait(200);
    for (let i = 0; i < 40; i += 1) {
      bench.tap("cross");
    }
    bench.wait(3000);
    expect(bench.button.ps.verdict).toBe("no-response");
    expect(bench.button.cross.verdict).toBe("untested");
  });

  test("a tap shorter than a frame counts through the press count", () => {
    const bench = new Bench([ps]).wait(200);
    for (let i = 0; i < 3; i += 1) {
      bench.set("ps", false, 1).wait(250);
    }
    expect(bench.button.ps.verdict).toBe("approved");
  });

  test("a bounce on release is counted and does not answer the next request", () => {
    const bench = new Bench([ps]).wait(200);
    bench.set("ps", true).wait(100).set("ps", false).set("ps", true);
    bench.set("ps", false);
    expect(bench.session.waitingRelease).toBe(true);
    expect(bench.session.pulse?.index).toBe(1);
    bench.wait(250).tap("ps").tap("ps");
    expect(bench.button.ps).toMatchObject({
      verdict: "intermittent",
      answered: 3,
      bounces: 1,
    });
  });

  test("a bounce within one frame only shows in the press count", () => {
    const bench = new Bench([ps]).wait(200);
    bench.set("ps", true, 2).wait(100).set("ps", false).wait(250);
    bench.tap("ps").tap("ps");
    expect(bench.button.ps).toMatchObject({ answered: 3, bounces: 1 });
  });

  test("two fast finger taps are not a bounce", () => {
    const bench = new Bench([ps]).wait(200);
    bench.set("ps", true).wait(60).set("ps", false).wait(80);
    bench.set("ps", true).wait(60).set("ps", false).wait(250);
    bench.tap("ps").tap("ps");
    expect(bench.button.ps.verdict).toBe("approved");
  });

  test("L2 flickering at the threshold is a bounce only when it is digital", () => {
    expect(flicker(true)).toBe("approved");
    expect(flicker(false)).toBe("intermittent");
  });

  test("a requested button that never releases does not hold the test up", () => {
    const bench = new Bench([ps]).wait(200).set("ps", true).wait(16_000);
    expect(bench.session.phase).toBe("done");
    expect(bench.button.ps).toMatchObject({
      verdict: "intermittent",
      answered: 1,
      stuck: true,
    });
  });

  test("another stuck button delays the test only once", () => {
    const bench = new Bench([ps]).set("cross", true).wait(5200);
    bench.tap("ps").tap("ps").tap("ps");
    expect(bench.button.ps.verdict).toBe("approved");
  });
});

describe("rest", () => {
  test("measures center, wavering and stuck buttons in 3 s", () => {
    const bench = new Bench([{ kind: "rest" }]);
    bench.set("circle", true, 0);
    for (let i = 0; i < 190; i += 1) {
      bench.stick(i % 2 ? 0.2 : 0.1, 0);
    }
    expect(bench.session.phase).toBe("done");
    expect(bench.button.circle.stuck).toBe(true);
    expect(bench.button.cross.stuck).toBe(false);
    const { rest } = bench.session.results.sticks.left;
    expect(rest.x).toBeCloseTo(0.15, 1);
    expect(rest.noise).toBeCloseTo(0.1, 2);
  });

  test("touching the controller restarts the measurement", () => {
    const bench = new Bench([{ kind: "rest" }]).wait(2000).tap("cross");
    expect(bench.session.stepProgress).toBeLessThan(0.2);
    bench.wait(3000);
    expect(bench.session.phase).toBe("done");
    expect(bench.button.cross.stuck).toBe(false);
  });

  test("a button that fires by itself does not hold the test up", () => {
    const bench = new Bench([{ kind: "rest" }]);
    for (let i = 0; i < 40; i += 1) {
      bench.tap("cross");
    }
    expect(bench.session.phase).toBe("done");
  });
});

const trigger = (peak: number, rest = 0) => {
  const bench = new Bench([{ kind: "trigger", trigger: "l2" }]);
  for (const l2 of [0, peak / 2, peak, peak / 2, rest]) {
    bench.push({ triggers: { l2, r2: 0 } });
  }
  return bench.wait(15_500).session.results.triggers.l2;
};

const swipe = (rows: number, newContactAt?: number) => {
  const bench = new Bench([{ kind: "touchpad" }]);
  for (let row = 0; row < rows; row += 1) {
    for (const x of [0, 0.3, 0.7, 1]) {
      bench.push({
        touches: [
          {
            id:
              row * 2 +
              (newContactAt !== undefined && x > newContactAt ? 1 : 0),
            x,
            y: (row + 0.5) / 6,
          },
        ],
      });
    }
  }
  return bench.push({ touches: [] }).wait(30_500).session.results.touchpad;
};

describe("triggers, sticks and touchpad", () => {
  test("trigger", () => {
    expect(trigger(1)).toEqual({ verdict: "approved", rest: 0, max: 1 });
    expect(trigger(0.7).verdict).toBe("out-of-spec");
    expect(trigger(1, 0.2)).toMatchObject({
      verdict: "out-of-spec",
      rest: 0.2,
    });
    expect(trigger(0).verdict).toBe("no-response");
  });

  const left: Step[] = [{ kind: "stick", stick: "left" }];

  test("two full laps approve without waiting for the deadline", () => {
    const { session } = new Bench(left).circle(1);
    expect(session.phase).toBe("done");
    expect(session.results.sticks.left.verdict).toBe("approved");
  });

  test("short range, half circle and dead stick", () => {
    const verdict = (bench: Bench) =>
      bench.wait(20_500).session.results.sticks.left.verdict;
    expect(verdict(new Bench(left).circle(0.88))).toBe("out-of-spec");
    expect(verdict(new Bench(left).circle(1, 0.5))).toBe("out-of-spec");
    expect(verdict(new Bench(left))).toBe("no-response");
    // Resting off center is not a response either.
    expect(verdict(new Bench(left).stick(0.3, 0))).toBe("no-response");
  });

  test("an offset center fails even with a perfect circle", () => {
    const bench = new Bench([{ kind: "rest" }, ...left]);
    for (let i = 0; i < 190; i += 1) {
      bench.stick(0.2, 0);
    }
    bench.circle(1);
    expect(bench.session.results.sticks.left.verdict).toBe("out-of-spec");
  });

  test("touchpad: swept, half swept, with a dead band and untouched", () => {
    expect(swipe(6).verdict).toBe("approved");
    expect(swipe(3)).toEqual({ verdict: "out-of-spec", coverage: 0.5 });
    // The contact drops between 0.3 and 0.7: interpolation does not hide the band.
    expect(swipe(6, 0.5).verdict).toBe("out-of-spec");
    expect(swipe(0)).toEqual({ verdict: "no-response", coverage: 0 });
  });
});

describe("session", () => {
  test("with no input at all, the default test reaches its end", () => {
    const bench = new Bench().wait(6 * 60_000);
    expect(bench.session.phase).toBe("done");
    expect(bench.session.index).toBe(stepsFor(FULL_DUALSHOCK4).length);
  });

  test("pause freezes, and resuming gives the full time again", () => {
    const bench = new Bench([ps]).wait(4000);
    bench.session = engine.pause(bench.session);
    const paused = bench.session;
    bench.wait(20_000);
    expect(bench.session).toBe(paused);
    bench.session = engine.resume(paused);
    bench.wait(200);
    expect(bench.session.pulse?.index).toBe(0);
    expect(bench.session.pulse?.timeLeft).toBeGreaterThan(0.9);
  });

  test("a reconnection invents no presses and spends no time", () => {
    const bench = new Bench([ps]).wait(4000);
    bench.push(emptyFrame(), -bench.frame.t);
    const presses = { ...emptyFrame().presses, ps: 9 };
    bench.push({ presses }, 60_000).wait(200);
    expect(bench.session.pulse).toMatchObject({ index: 0 });
    expect(bench.session.pulse?.timeLeft).toBeGreaterThan(0.9);
  });

  test("skipping leaves it untested", () => {
    const bench = new Bench([ps, { kind: "touchpad" }]).wait(200).tap("ps");
    bench.session = engine.skip(bench.session);
    expect(bench.session.index).toBe(1);
    expect(bench.button.ps.verdict).toBe("untested");
    bench.session = engine.skip(bench.session);
    expect(bench.session.phase).toBe("done");
    expect(engine.skip(bench.session)).toBe(bench.session);
  });

  test("a retest changes only what was asked", () => {
    const bench = new Bench([ps, { kind: "button", button: "cross" }]);
    bench.wait(16_000).tap("cross").tap("cross").tap("cross");
    const before = bench.session.results;
    bench.session = engine.retest(bench.session, [ps]);
    expect(bench.session.phase).toBe("running");
    expect(bench.button.ps.verdict).toBe("untested");
    bench.wait(200).tap("ps").tap("ps").tap("ps");
    expect(bench.button.ps.verdict).toBe("approved");
    expect(bench.button.cross).toEqual(before.buttons.cross);
    expect(before.buttons.ps.verdict).toBe("no-response");
  });

  for (const mode of SIMULATED_FAULTS) {
    test(`the simulator (${mode}) completes the guided test`, () => {
      let session = engine.createSession();
      // Starts mid-cycle, like someone opening the page at any time.
      for (
        let t = 2500;
        session.phase !== "done" && t < 600_000;
        t += 1000 / 60
      ) {
        session = engine.advance(session, { ...simulatedFrame(t, mode), t });
      }
      expect(session.phase).toBe("done");
      const report = engine.buildReport(session, INFO, new Date());
      expect(suspectParts(report)).toEqual(SUSPECTS[mode]);
      expect(verdictCounts(report)["no-response"]).toBe(
        mode === "dead-ps-button" ? 1 : 0
      );
    });
  }
});

const SWITCH: Capabilities = {
  analogTriggers: false,
  buttons: BUTTONS.filter((button) => button !== "touchpad"),
  motion: true,
  rumble: false,
  touchpad: false,
};

const unreadKinds = (model: ControllerModel) =>
  unreadableSteps({ capabilities: SWITCH, model }).map(({ kind }) => kind);

describe("capabilities", () => {
  test("only what the source reads is asked for", () => {
    const kinds = stepsFor(SWITCH).map(({ kind }) => kind);
    expect(kinds).not.toContain("trigger");
    expect(kinds).not.toContain("touchpad");
    expect(kinds.filter((kind) => kind === "button")).toHaveLength(17);
    const { steps } = engine.createSession({ capabilities: SWITCH });
    expect(steps).toEqual(stepsFor(SWITCH));
  });

  test("an input the model has but the source misses is unreadable", () => {
    expect(unreadKinds("dualsense")).toEqual([
      "button",
      "trigger",
      "trigger",
      "touchpad",
    ]);
    expect(unreadKinds("switch-pro")).toEqual([]);
    expect(unreadKinds("unknown")).toEqual([]);
  });

  test("a test with no input ends with the unread inputs untested", () => {
    const bench = new Bench(undefined, SWITCH).wait(6 * 60_000);
    expect(bench.session.phase).toBe("done");
    const { results } = bench.session;
    expect(results.touchpad.verdict).toBe("untested");
    expect(results.triggers.l2.verdict).toBe("untested");
    expect(results.buttons.l2.verdict).toBe("no-response");
  });
});

test("a report holds what was measured, dated in local time", () => {
  const session = engine.createSession({ steps: [] });
  const date = new Date(2026, 11, 28, 18, 15, 30);
  expect(engine.buildReport(session, INFO, date)).toEqual({
    controller: INFO,
    createdAt: date.toISOString(),
    id: "2026-12-28-181530",
    results: session.results,
    schema: 2,
  });
});
