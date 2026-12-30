import { afterEach, describe, expect, test } from "bun:test";

import {
  BUTTONS,
  CONTROLLER_MODELS,
  FULL_DUALSHOCK4,
} from "@lab/controller/contract";

import { baseLocale, overwriteGetLocale } from "@/paraglide/runtime.js";

import { formatAxis, formatDate, shortName } from "./format";
import { buttonName, checklistFor, stepName } from "./parts";

afterEach(() => overwriteGetLocale(() => baseLocale));

describe("names", () => {
  test("ids are positions: the bottom button is B on Switch and A on Xbox", () => {
    expect(buttonName("cross", "switch-pro")).toBe("B");
    expect(buttonName("cross", "xbox-one")).toBe("A");
    expect(buttonName("cross", "dualshock4")).toBe("Cross");
    expect(buttonName("share", "dualsense")).toBe("Create");
  });

  test("follow the locale", () => {
    overwriteGetLocale(() => "pt-BR");
    expect(buttonName("ps", "dualshock4")).toBe("Botão PS");
    expect(stepName({ kind: "trigger", trigger: "l2" }, "switch-pro")).toBe(
      "Curso do ZL"
    );
  });

  test("are unique within a model, so a request is never ambiguous", () => {
    for (const model of CONTROLLER_MODELS) {
      const names = BUTTONS.map((button) => buttonName(button, model));
      expect(new Set(names).size).toBe(BUTTONS.length);
    }
  });
});

test("the checklist leaves out what the source cannot read", () => {
  const checklist = checklistFor({
    ...FULL_DUALSHOCK4,
    analogTriggers: false,
    buttons: ["cross"],
    touchpad: false,
  });
  expect(checklist).toEqual([
    { button: "cross", kind: "button" },
    { kind: "stick", stick: "left" },
    { kind: "stick", stick: "right" },
  ]);
});

describe("format", () => {
  test("numbers and dates follow the locale", () => {
    const iso = "2026-12-28T18:15:00.000Z";
    expect(formatAxis(-0.5)).toBe("−0.50");
    expect(formatDate(iso, "UTC")).toStartWith("12/28/26");
    overwriteGetLocale(() => "pt-BR");
    expect(formatAxis(-0.5)).toBe("−0,50");
    expect(formatDate(iso, "UTC")).toStartWith("28/12/2026");
  });

  test("drops the ids that browsers add to a controller's name", () => {
    expect(
      shortName("Xbox Pad (STANDARD GAMEPAD Vendor: 045e Product: 02fd)")
    ).toBe("Xbox Pad");
    expect(shortName("045e-02fd-Xbox Pad")).toBe("Xbox Pad");
    expect(shortName("Wireless Controller")).toBe("Wireless Controller");
  });
});
