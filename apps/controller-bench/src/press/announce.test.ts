import { describe, expect, test } from "bun:test";

import type { Step } from "@/diagnosis/contract";

import { announcements } from "./announce";
import type { Moment } from "./announce";

const STEPS: Step[] = [
  { kind: "rest" },
  { button: "cross", kind: "button" },
  { button: "circle", kind: "button" },
];
const SCENE = { held: false, model: "dualshock4", simulated: false } as const;

const moment = (
  index: number,
  request: number | null,
  change: Partial<Moment> = {}
): Moment => ({
  marks: [],
  session: {
    index,
    pulse: { index: request ?? 0, timeLeft: 1, total: 3 },
    steps: STEPS,
    waitingRelease: request === null,
  },
  stamped: null,
  ...change,
});

describe("announcements", () => {
  test("each request says its button and its number", () => {
    expect(announcements(moment(1, null), moment(1, 1), SCENE)).toEqual([
      "Cross, request 2 of 3.",
    ]);
  });

  test("the time running out is never announced", () => {
    const later = moment(1, 1);
    if (later.session?.pulse) {
      later.session.pulse.timeLeft = 0.1;
    }
    expect(announcements(moment(1, 1), later, SCENE)).toEqual([]);
  });

  test("an answer asks for the release only while the button is down", () => {
    const answered = moment(1, null, { marks: [true] });
    expect(
      announcements(moment(1, 0), answered, { ...SCENE, held: true })
    ).toEqual(["Answered.", "Release."]);
    expect(announcements(moment(1, 0), answered, SCENE)).toEqual(["Answered."]);
    expect(
      announcements(moment(1, 0), moment(1, null, { marks: [false] }), SCENE)
    ).toEqual(["No response."]);
  });

  test("a simulation gives no orders", () => {
    const scene = { ...SCENE, held: true, simulated: true };
    const answered = moment(1, null, { marks: [true] });
    expect(announcements(moment(1, 0), answered, scene)).toEqual(["Answered."]);
    expect(
      announcements(
        { marks: [], session: null, stamped: null },
        moment(0, null),
        scene
      )
    ).toEqual([
      "Align the paper. The simulated controller is at rest, with nobody touching it.",
    ]);
  });

  test("the end of an item says its verdict", () => {
    const next = moment(2, null, {
      stamped: { count: 1, step: STEPS[1], verdict: "approved" },
    });
    expect(announcements(moment(1, null), next, SCENE)).toEqual([
      "Cross: Approved.",
    ]);
  });
});
