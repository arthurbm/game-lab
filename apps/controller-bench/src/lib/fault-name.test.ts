import { expect, test } from "bun:test";

import { SIMULATED_MODELS } from "@lab/controller/sources/simulated-models";

import { faultName, faultsOf, keepFault } from "./fault-name";

test("faults carry the names printed on each controller", () => {
  expect(faultName("bouncing-button", "xbox-one")).toBe("A double-presses");
  expect(faultName("bouncing-button", "switch-pro")).toBe("B double-presses");
  expect(faultName("sticky-trigger", "xbox-one")).toBe("RT does not return");
  expect(faultName("sticky-trigger", "dualsense")).toBe("R2 does not return");
});

test("a fault the next controller cannot have becomes none", () => {
  expect(keepFault("sticky-trigger", "joy-con")).toBe("none");
  expect(keepFault("stick-drift", "joy-con")).toBe("stick-drift");
});

test("every controller has distinct, non-empty fault names", () => {
  for (const model of SIMULATED_MODELS) {
    const names = faultsOf(model).map((fault) => faultName(fault, model));
    expect(new Set(names).size).toBe(names.length);
    expect(names.every(Boolean)).toBe(true);
  }
});
