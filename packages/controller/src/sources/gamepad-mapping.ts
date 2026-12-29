/** What the Gamepad API's identifiers and "standard" layout mean to us. */

import { BUTTONS } from "../contract";
import type { ButtonId, Capabilities, ControllerModel } from "../contract";

/** W3C standard gamepad: the button at each index, by position. */
export const STANDARD_BUTTONS: readonly ButtonId[] = [
  "cross",
  "circle",
  "square",
  "triangle",
  "l1",
  "r1",
  "l2",
  "r2",
  "share",
  "options",
  "l3",
  "r3",
  "dpadUp",
  "dpadDown",
  "dpadLeft",
  "dpadRight",
  "ps",
];
/**
 * Outside the standard. Chrome puts the touchpad click here for Sony
 * controllers, but the capture button for a Switch Pro.
 */
export const TOUCHPAD_INDEX = 17;

const SONY = "054c";
const MICROSOFT = "045e";
const NINTENDO = "057e";

const MODELS: Record<string, ControllerModel> = {
  [`${SONY}:05c4`]: "dualshock4",
  [`${SONY}:09cc`]: "dualshock4",
  [`${SONY}:0ba0`]: "dualshock4",
  [`${SONY}:0ce6`]: "dualsense",
  [`${SONY}:0df2`]: "dualsense",
  [`${NINTENDO}:2006`]: "joy-con",
  [`${NINTENDO}:2007`]: "joy-con",
  [`${NINTENDO}:2009`]: "switch-pro",
  [`${NINTENDO}:200e`]: "joy-con",
};
/** Xbox One and Series, over USB and Bluetooth. The Xbox 360 is another one. */
const XBOX_ONE_PRODUCTS = new Set([
  "02d1",
  "02dd",
  "02e0",
  "02e3",
  "02ea",
  "02fd",
  "02ff",
  "0b00",
  "0b05",
  "0b0a",
  "0b12",
  "0b13",
  "0b20",
  "0b22",
]);

/** A lone Joy-Con held sideways: no directional pad and only one stick. */
const SINGLE_JOY_CONS = new Set([`${NINTENDO}:2006`, `${NINTENDO}:2007`]);
const SINGLE_JOY_CON_BUTTONS: ReadonlySet<ButtonId> = new Set([
  "cross",
  "circle",
  "square",
  "triangle",
  "l1",
  "r1",
  "l3",
]);

/** "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)" */
const CHROME_ID =
  /Vendor: (?<vendor>[\da-f]{4}) Product: (?<product>[\da-f]{4})/iu;
/** "054c-09cc-Wireless Controller", without the zeros on macOS. */
const FIREFOX_ID = /^(?<vendor>[\da-f]{1,4})-(?<product>[\da-f]{1,4})-/iu;
const CHROME_SUFFIX =
  /\s*\((?:[^()]*Vendor: |[^()]*STANDARD GAMEPAD)[^()]*\)$/u;
/**
 * Windows hands over XInput controllers without brand or model. They all follow
 * the Xbox layout, so that is what the page draws and names, saying it is a guess.
 */
const XINPUT = /xinput/iu;
/** Some systems name a Bluetooth device after its address. */
const ADDRESS = /(?:[\da-f]{2}[:-]){5}[\da-f]{2}/giu;

export interface GamepadIdentity {
  name: string;
  model: ControllerModel;
  /** Only the family is certain: see XINPUT. */
  guessed: boolean;
  /** Lower-case hex, four digits. null when the browser hides them. */
  vendor: string | null;
  product: string | null;
}

export const identifyGamepad = (id: string): GamepadIdentity => {
  const groups = (CHROME_ID.exec(id) ?? FIREFOX_ID.exec(id))?.groups;
  const vendor = groups?.vendor.toLowerCase().padStart(4, "0") ?? null;
  const product = groups?.product.toLowerCase().padStart(4, "0") ?? null;
  const name = id
    .replace(CHROME_SUFFIX, "")
    .replace(FIREFOX_ID, "")
    .replaceAll(ADDRESS, "")
    .trim();

  let model: ControllerModel = MODELS[`${vendor}:${product}`] ?? "unknown";
  if (vendor === MICROSOFT && product && XBOX_ONE_PRODUCTS.has(product)) {
    model = "xbox-one";
  }
  const guessed = model === "unknown" && vendor === null && XINPUT.test(id);
  if (guessed) {
    model = "xbox-one";
  }
  return { guessed, model, name, product, vendor };
};

/**
 * Only what this layout really gives. A layout the browser did not recognize
 * has unknown button positions, so none is claimed: untested is better than a
 * made-up fault.
 */
export const gamepadCapabilities = (
  { model, vendor, product }: GamepadIdentity,
  {
    standard,
    buttonCount,
    axisCount,
    canRumble,
  }: {
    standard: boolean;
    buttonCount: number;
    axisCount: number;
    canRumble: boolean;
  }
): Capabilities => {
  const none = { motion: false, rumble: canRumble, touchpad: false };
  if (!standard) {
    return {
      ...none,
      analogTriggers: false,
      buttons: [],
      sticks: axisCount >= 2 ? ["left"] : [],
    };
  }
  const single = SINGLE_JOY_CONS.has(`${vendor}:${product}`);
  const exposed = new Set(STANDARD_BUTTONS.slice(0, buttonCount));
  const hasTouchpad = model === "dualshock4" || model === "dualsense";
  if (hasTouchpad && buttonCount > TOUCHPAD_INDEX) {
    exposed.add("touchpad");
  }
  return {
    ...none,
    analogTriggers: vendor !== NINTENDO,
    buttons: BUTTONS.filter(
      (button) =>
        exposed.has(button) && (!single || SINGLE_JOY_CON_BUTTONS.has(button))
    ),
    sticks: single || axisCount < 4 ? ["left"] : ["left", "right"],
  };
};
