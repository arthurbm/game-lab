/// <reference types="bun" />
import { afterEach, describe, expect, test } from "bun:test";

import { BUTTONS, FULL_DUALSHOCK4 } from "@lab/controller/contract";
import type { ButtonId } from "@lab/controller/contract";

import { buttonName } from "@/lib/parts";
import { getLocale, overwriteGetLocale } from "@/paraglide/runtime.js";
import { goodReport, killButtons } from "@/reports/fixtures";

import type { Report } from "./contract";
import { describeReport, suspectParts } from "./describe";

const originalGetLocale = getLocale;
afterEach(() => overwriteGetLocale(originalGetLocale));

const inLocale = (locale: "en" | "pt-BR", report: Report) => {
  overwriteGetLocale(() => locale);
  return describeReport(report);
};

const causes = (dead: ButtonId[]) =>
  inLocale("en", killButtons(goodReport(), dead)).causes.join("\n");

const drifting = (report = goodReport()) => {
  report.results.sticks.left = {
    ...report.results.sticks.left,
    rest: { noise: 0.01, x: 0.18, y: 0 },
    verdict: "out-of-spec",
  };
  return report;
};

describe("language", () => {
  test("the same report reads in both languages", () => {
    const report = drifting(killButtons(goodReport(), ["l1", "r1"]));
    const en = inLocale("en", report);
    expect(en.headline).toStartWith("3 inputs with a fault: L1, R1, and ");
    expect(en.findings[0].text).toContain("did not answer any of the 3");
    const pt = inLocale("pt-BR", report);
    expect(pt.headline).toStartWith("3 entradas com falha: L1, R1 e ");
    expect(pt.findings[0].text).toContain("não respondeu a nenhum dos 3");
    expect(pt.findings).toHaveLength(en.findings.length);
  });

  test("plurals follow the count", () => {
    const untested = (buttons: ButtonId[]) => {
      const report = goodReport();
      for (const button of buttons) {
        report.results.buttons[button].verdict = "untested";
      }
      return report;
    };
    const one = untested(["l1"]);
    const two = untested(["l1", "r1"]);
    expect(inLocale("en", one).headline).toContain("1 input was left");
    expect(inLocale("en", two).headline).toContain("2 inputs were left");
    expect(inLocale("pt-BR", one).headline).toContain("1 entrada ficou");
    expect(inLocale("pt-BR", two).headline).toContain("2 entradas ficaram");
  });
});

describe("DualShock 4", () => {
  test("only the PS button fails: isolated, contact or film", () => {
    const report = killButtons(goodReport(), ["ps"]);
    const { findings, headline, nextSteps } = inLocale("en", report);
    expect(headline).toContain(
      `Isolated fault: ${buttonName("ps", "dualshock4")}`
    );
    expect(findings[0].severity).toBe("fault");
    expect(causes(["ps"])).toMatch(/isolated at .*rubber contact.*film/u);
    expect(nextSteps.join("\n")).toContain("isopropyl alcohol");
    expect(suspectParts(report)).toEqual(["ps"]);
  });

  test("several faults look for a common cause", () => {
    expect(causes(["dpadUp", "dpadLeft", "l1"])).toContain("left side");
    expect(causes(["cross", "r1"])).toContain("right side");
    expect(causes(["cross", "dpadUp"])).toContain("share the same");
    expect(causes(BUTTONS.filter((b) => b !== "l3" && b !== "r3"))).toContain(
      "loose on the board"
    );
    // L3 and R3 are not on the film.
    expect(causes(["l3", "r3"])).not.toContain("film");
  });

  test("drift is measured in one place and explained in another", () => {
    const { causes: probable, findings } = inLocale("en", drifting());
    expect(findings[0].text).toContain("18% away from center");
    expect(findings[0].text).not.toContain("module");
    expect(probable.join("\n")).toContain("stick module");
    expect(suspectParts(drifting())).toEqual(["stick-left"]);
  });

  test("all good suggests no repair", () => {
    const { causes: probable, nextSteps, note } = describeReport(goodReport());
    expect(nextSteps).toHaveLength(1);
    expect(probable).toEqual([]);
    expect(note).toBeNull();
  });

  test("an input the source cannot read is said, not failed", () => {
    const report = goodReport(0, {
      capabilities: {
        ...FULL_DUALSHOCK4,
        buttons: BUTTONS.filter((b) => b !== "ps" && b !== "touchpad"),
        touchpad: false,
      },
      source: "gamepad",
    });
    report.results.buttons.ps.verdict = "untested";
    report.results.touchpad.verdict = "untested";
    const { findings, headline } = inLocale("en", report);
    expect(headline).toBe("No fault in what this connection can read.");
    expect(findings.at(-1)?.severity).toBe("info");
    expect(suspectParts(report)).toEqual([]);
  });
});

test("other models get measurements, a note and no guess about the inside", () => {
  const report = drifting(
    killButtons(goodReport(0, { model: "dualsense" }), ["cross", "circle"])
  );
  for (const locale of ["en", "pt-BR"] as const) {
    const opinion = inLocale(locale, report);
    expect(opinion.causes).toEqual([]);
    expect(opinion.note).toContain("DualShock 4");
    expect(JSON.stringify(opinion)).not.toMatch(
      /film|película|module|módulo|JDM|PS4/u
    );
    expect(opinion.findings.map(({ text }) => text).join()).toContain("18%");
  }
  expect(inLocale("en", report).headline).toContain("reference limits");
});
