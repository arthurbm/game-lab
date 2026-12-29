import { describe, expect, test } from "bun:test";

import { FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { ControllerInfo } from "@lab/controller/contract";
import { renderToStaticMarkup } from "react-dom/server";

import { runSimulatedTest } from "@/components/landing/simulated-test";
import { Engraving } from "@/components/press/sheet";
import type { Report } from "@/diagnosis/contract";
import { emptyResults } from "@/diagnosis/results";
import { goodReport, killButtons } from "@/reports/fixtures";

import { hatchBox, hatchCircle, rosette } from "./geometry";
import { BRAIDS, ROSETTES, ROSETTE_RADIUS, TRIOS, WASH } from "./layout";
import { plateOf } from "./plate";

const print = (report: Report) =>
  renderToStaticMarkup(
    <Engraving
      plate={plateOf(report)}
      label="print"
      text={{ date: "28 Dec 2026", serial: report.id }}
    />
  );

const draw = (report: Report) => {
  const { design, sticks } = plateOf(report);
  return rosette(sticks.left, design, ROSETTES.left, ROSETTE_RADIUS);
};

const BASIC: Partial<ControllerInfo> = {
  capabilities: {
    ...FULL_DUALSHOCK4,
    analogTriggers: false,
    buttons: FULL_DUALSHOCK4.buttons.filter((button) => button !== "touchpad"),
    sticks: ["left"],
    touchpad: false,
  },
  source: "gamepad",
};

describe("the print", () => {
  test("is the same for the same results", () => {
    expect(print(goodReport())).toBe(print(structuredClone(goodReport())));
  });

  test("differs between two units of the same model", () => {
    const other = goodReport();
    other.results.sticks.left.rest = { noise: 0.01, x: -0.03, y: 0.02 };
    expect(draw(other).core).not.toBe(draw(goodReport()).core);
    expect(draw(other).middle).not.toBe(draw(goodReport()).middle);
  });

  test("has another pattern and ink for another controller", () => {
    const other = goodReport(0, { model: "xbox-one", name: "Xbox Controller" });
    expect(plateOf(other).design).not.toEqual(plateOf(goodReport()).design);
    expect(print(other)).toContain("#106c3e");
    expect(print(goodReport())).not.toContain("#106c3e");
  });

  test("hatches everything in a report with nothing tested", () => {
    const svg = print({ ...goodReport(), results: emptyResults() });
    for (const box of [WASH, BRAIDS.l2, BRAIDS.r2]) {
      expect(svg).toContain(hatchBox(box));
    }
    expect(svg).toContain(hatchCircle(ROSETTES.left, ROSETTE_RADIUS));
    expect(svg).toContain(hatchBox(TRIOS.cross.box, 9));
    expect(svg).not.toContain("NaN");
  });

  test("hatches only what the source cannot read", () => {
    const { buttons, sticks, touchpad, triggers } = plateOf(
      goodReport(0, BASIC)
    );
    expect(touchpad.state).toBe("untested");
    expect(triggers.l2.state).toBe("untested");
    expect(buttons.touchpad.state).toBe("untested");
    expect(sticks.right.state).toBe("untested");
    expect(sticks.left.state).toBe("drawn");
    expect(buttons.cross.state).toBe("drawn");
  });

  test("leaves a blank for each missed press", () => {
    const report = killButtons(goodReport(), ["ps"]);
    report.results.buttons.cross = {
      answered: 2,
      asked: 3,
      bounces: 5,
      stuck: true,
      verdict: "intermittent",
    };
    const { buttons } = plateOf(report);
    expect(buttons.ps).toMatchObject({
      missed: 3,
      punched: 0,
      state: "silent",
    });
    expect(buttons.cross).toMatchObject({
      doubled: true,
      missed: 1,
      punched: 2,
      stuck: true,
    });
  });

  test("survives numbers no controller sends", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, -1e9, 1e9]) {
      const report = goodReport();
      const { buttons, sticks, touchpad, triggers } = report.results;
      buttons.cross.answered = value;
      buttons.cross.asked = value;
      sticks.left.rest = { noise: value, x: value, y: value };
      sticks.left.range = {
        maxX: value,
        maxY: value,
        minX: value,
        minY: value,
      };
      touchpad.coverage = value;
      triggers.l2.max = value;
      triggers.l2.rest = value;
      expect(print(report)).not.toMatch(/NaN|Infinity/u);
    }
  });

  test("always says when it is a simulation", () => {
    expect(print(runSimulatedTest("stick-drift"))).toContain("SIMULATION");
    expect(print(goodReport())).not.toContain("SIMULATION");
  });

  test("shows the requests of the current button as they close", () => {
    const { controller, results } = goodReport();
    const { buttons } = plateOf({
      controller,
      marks: { answers: [false, true], button: "cross" },
      pending: [{ button: "cross", kind: "button" }],
      results,
    });
    expect(buttons.cross).toMatchObject({
      missed: 1,
      punched: 1,
      state: "pending",
    });
  });
});
