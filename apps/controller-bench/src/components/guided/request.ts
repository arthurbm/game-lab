import type { ButtonId, ControllerModel } from "@lab/controller/contract";

import type { Step } from "@/diagnosis/contract";
import { buttonName, stepName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

interface Request {
  verb: string;
  /** In poster type, to be read from a distance. */
  target: string;
  how: string;
}

type Texts = Partial<Record<ButtonId, () => string>>;

/** Spelled out: in poster type an arrow reads worse than the word. */
const TARGETS: Texts = {
  dpadDown: m.bench_ask_dpad_down,
  dpadLeft: m.bench_ask_dpad_left,
  dpadRight: m.bench_ask_dpad_right,
  dpadUp: m.bench_ask_dpad_up,
};

/** Where to find the button, on every model. */
const HOW: Texts = {
  l1: m.bench_how_l1,
  l2: m.bench_how_l2,
  l3: m.bench_how_l3,
  r1: m.bench_how_r1,
  r2: m.bench_how_r2,
  r3: m.bench_how_r3,
  touchpad: m.bench_how_touchpad,
};

const PLAYSTATION: Texts = {
  options: m.bench_how_playstation_options,
  ps: m.bench_how_playstation_ps,
  share: m.bench_how_playstation_share,
};

const SWITCH: Texts = {
  options: m.bench_how_switch_options,
  ps: m.bench_how_switch_ps,
  share: m.bench_how_switch_share,
};

const HOW_BY_MODEL: Record<ControllerModel, Texts> = {
  dualsense: PLAYSTATION,
  dualshock4: PLAYSTATION,
  "joy-con": SWITCH,
  "switch-pro": SWITCH,
  unknown: {},
  "xbox-one": {
    options: m.bench_how_xbox_options,
    ps: m.bench_how_xbox_ps,
    share: m.bench_how_xbox_share,
  },
};

export const requestFor = (step: Step, model: ControllerModel): Request => {
  switch (step.kind) {
    case "rest": {
      return {
        how: m.bench_ask_rest_how(),
        target: m.bench_ask_rest_target(),
        verb: m.bench_ask_rest(),
      };
    }
    case "button": {
      const { button } = step;
      const how =
        HOW_BY_MODEL[model][button] ?? HOW[button] ?? m.bench_ask_press_how;
      return {
        how: how(),
        target: TARGETS[button]?.() ?? buttonName(button, model),
        verb: m.bench_ask_press(),
      };
    }
    case "trigger": {
      return {
        how: m.bench_ask_trigger_how(),
        target: m.bench_ask_trigger_target({
          trigger: buttonName(step.trigger, model),
        }),
        verb: m.bench_ask_trigger(),
      };
    }
    case "stick": {
      return {
        how: m.bench_ask_stick_how(),
        target: stepName(step, model),
        verb: m.bench_ask_stick(),
      };
    }
    case "touchpad": {
      return {
        how: m.bench_ask_touchpad_how(),
        target: m.bench_touchpad(),
        verb: m.bench_ask_touchpad(),
      };
    }
    default: {
      return step satisfies never;
    }
  }
};

/** The same step told as something to watch, for a controller that plays alone. */
export const demonstrationOf = (step: Step, model: ControllerModel): string => {
  switch (step.kind) {
    case "rest": {
      return m.press_sim_rest();
    }
    case "button": {
      const { button } = step;
      return button === "ps"
        ? m.press_sim_button_ps()
        : m.press_sim_button({
            button: TARGETS[button]?.() ?? buttonName(button, model),
          });
    }
    case "trigger": {
      return m.press_sim_trigger({ trigger: buttonName(step.trigger, model) });
    }
    case "stick": {
      return step.stick === "left"
        ? m.press_sim_stick_left()
        : m.press_sim_stick_right();
    }
    case "touchpad": {
      return m.press_sim_touchpad();
    }
    default: {
      return step satisfies never;
    }
  }
};
