/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { StreamEvent } from "../contract";
import { GamepadReader } from "./gamepad";
import type { GamepadLike } from "./gamepad";
import { gamepadCapabilities, identifyGamepad } from "./gamepad-mapping";

const DS4 = "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)";
const SWITCH_PRO =
  "Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)";

const pad = (
  held: number[] = [],
  change: Partial<GamepadLike> = {},
  count = 18
): GamepadLike => ({
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: count }, (_, index) => ({
    pressed: held.includes(index),
    value: held.includes(index) ? 1 : 0,
  })),
  connected: true,
  id: DS4,
  index: 0,
  mapping: "standard",
  timestamp: 100,
  ...change,
});

const frameOf = (events: StreamEvent[]) => {
  const event = events.at(-1);
  if (event?.type !== "frame") {
    throw new Error("expected a frame");
  }
  return event.frame;
};
const infoOf = (events: StreamEvent[]) => {
  const [event] = events;
  if (event?.type !== "connected") {
    throw new Error("expected a connection");
  }
  return event.info;
};

const model = (id: string) => identifyGamepad(id).model;

const capabilitiesOf = (id: string, buttonCount: number, standard = true) =>
  gamepadCapabilities(identifyGamepad(id), {
    axisCount: 4,
    buttonCount,
    canRumble: false,
    standard,
  });

describe("identification", () => {
  test("Chrome, Firefox and Firefox on macOS", () => {
    for (const id of [
      DS4,
      "054c-09cc-Wireless Controller",
      "54c-9cc-Wireless Controller",
    ]) {
      expect(identifyGamepad(id)).toEqual({
        guessed: false,
        model: "dualshock4",
        name: "Wireless Controller",
        product: "09cc",
        vendor: "054c",
      });
    }
  });

  test("other models", () => {
    expect(model("045e-0b13-Xbox Wireless Controller")).toBe("xbox-one");
    expect(model("045e-028e-Xbox 360 Controller")).toBe("unknown");
    expect(model(SWITCH_PRO)).toBe("switch-pro");
    expect(
      model("Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)")
    ).toBe("joy-con");
    expect(model("054c-0ce6-DualSense Wireless Controller")).toBe("dualsense");
  });

  test("XInput hides who made it: the family is a guess, and says so", () => {
    expect(
      identifyGamepad("Xbox 360 Controller (XInput STANDARD GAMEPAD)")
    ).toMatchObject({
      guessed: true,
      model: "xbox-one",
      name: "Xbox 360 Controller",
    });
    expect(identifyGamepad("xinput")).toMatchObject({
      guessed: true,
      model: "xbox-one",
    });
    // A brand we do not draw is not an Xbox just because it is a gamepad.
    expect(
      identifyGamepad("Pad (STANDARD GAMEPAD Vendor: 2dc8 Product: 3106)")
    ).toMatchObject({ guessed: false, model: "unknown" });
  });

  test("an address in the name does not go through", () => {
    expect(identifyGamepad("054c-09cc-Pad 11:22:33:44:55:66").name).toBe("Pad");
  });
});

describe("capabilities", () => {
  test("the touchpad click only when it is exposed, and only on Sony's", () => {
    expect(capabilitiesOf(DS4, 18).buttons).toContain("touchpad");
    expect(capabilitiesOf(DS4, 17).buttons).not.toContain("touchpad");
    expect(capabilitiesOf(SWITCH_PRO, 18).buttons).not.toContain("touchpad");
    expect(capabilitiesOf(DS4, 16).buttons).not.toContain("ps");
  });

  test("Switch triggers are plain buttons", () => {
    expect(capabilitiesOf(SWITCH_PRO, 18).analogTriggers).toBe(false);
    expect(capabilitiesOf(DS4, 18).analogTriggers).toBe(true);
  });

  test("a lone Joy-Con has one stick and no directional pad", () => {
    const { buttons, sticks } = capabilitiesOf("057e-2006-Joy-Con (L)", 17);
    expect(sticks).toEqual(["left"]);
    expect(buttons).not.toContain("dpadUp");
  });

  test("an unknown layout claims no button", () => {
    expect(capabilitiesOf(DS4, 14, false)).toMatchObject({
      analogTriggers: false,
      buttons: [],
      sticks: ["left"],
    });
  });
});

describe("reader", () => {
  test("nothing, then a controller, then nothing again", () => {
    const reader = new GamepadReader();
    expect(reader.poll([null], 0)).toEqual([
      { reason: "not-found", type: "disconnected" },
    ]);
    expect(reader.poll([null], 16)).toEqual([]);
    expect(infoOf(reader.poll([pad()], 32))).toMatchObject({
      battery: null,
      model: "dualshock4",
      source: "gamepad",
    });
    expect(reader.poll([null], 48)).toEqual([
      { reason: "unplugged", type: "disconnected" },
    ]);
  });

  test("maps by position and counts presses once", () => {
    const reader = new GamepadReader();
    // Already held when it shows up: the browser needs that press to show it.
    expect(frameOf(reader.poll([pad([0])], 0)).presses.cross).toBe(0);
    reader.poll([pad()], 16);
    reader.poll([pad([0, 12, 17])], 32);
    const frame = frameOf(reader.poll([pad([0, 12, 17])], 48));
    expect(frame.buttons).toMatchObject({
      circle: false,
      cross: true,
      dpadUp: true,
      touchpad: true,
    });
    expect(frame.presses).toMatchObject({ cross: 1, dpadUp: 1, touchpad: 1 });
  });

  test("samples follow the browser's timestamp", () => {
    const reader = new GamepadReader();
    const at = (timestamp: number, now: number) =>
      frameOf(reader.poll([pad([], { timestamp })], now)).samples;
    expect(at(100, 101)).toEqual([]);
    expect(at(110, 117)).toEqual([110]);
    expect(at(110, 134)).toEqual([]);
  });

  test("reads the controller whose button was pressed last", () => {
    const reader = new GamepadReader();
    const other = (held: number[]) => pad(held, { id: SWITCH_PRO, index: 1 });
    expect(infoOf(reader.poll([pad(), other([])], 0)).model).toBe("dualshock4");
    expect(infoOf(reader.poll([pad(), other([1])], 16)).model).toBe(
      "switch-pro"
    );
    // Still held is not a new press.
    expect(reader.poll([pad(), other([1])], 32)).toHaveLength(1);
    expect(infoOf(reader.poll([pad([3]), other([1])], 48)).model).toBe(
      "dualshock4"
    );
    // The one in use leaves, and the other one takes over.
    expect(infoOf(reader.poll([null, other([])], 64)).model).toBe("switch-pro");
  });

  test("an unknown layout shows only what is certain", () => {
    const reader = new GamepadReader();
    const odd = pad([0, 6], { axes: [0.5, -0.5, -1, 0], mapping: "" });
    const frame = frameOf(reader.poll([odd], 0));
    expect(Object.values(frame.buttons)).not.toContain(true);
    expect(frame.triggers).toEqual({ l2: 0, r2: 0 });
    expect(frame.sticks).toEqual({
      left: { x: 0.5, y: -0.5 },
      right: { x: 0, y: 0 },
    });
  });
});
