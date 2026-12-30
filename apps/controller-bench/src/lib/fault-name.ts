import type { SimulatedFault } from "@lab/controller/sources/faults";
import { BOUNCING_BUTTON } from "@lab/controller/sources/faults";
import {
  simulatedFaults,
  simulatedInfo,
} from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";

import { m } from "@/paraglide/messages.js";

import { buttonName } from "./parts";

/** A simulated fault, with the button's name as printed on that controller. */
export const faultName = (
  fault: SimulatedFault,
  model: SimulatedModel
): string => {
  switch (fault) {
    case "bouncing-button": {
      return m.shell_fault_bouncing_button({
        button: buttonName(BOUNCING_BUTTON, model),
      });
    }
    case "dead-ps-button": {
      return m.shell_fault_dead_button({ button: buttonName("ps", model) });
    }
    case "stick-drift": {
      return m.shell_fault_stick_drift();
    }
    case "sticky-trigger": {
      return m.shell_fault_sticky_trigger({ trigger: buttonName("r2", model) });
    }
    case "none": {
      return m.shell_fault_none();
    }
    default: {
      return fault satisfies never;
    }
  }
};

export const faultsOf = (model: SimulatedModel): SimulatedFault[] =>
  simulatedFaults(simulatedInfo(model).capabilities);

/** The same fault on another controller, or none where it cannot happen. */
export const keepFault = (
  fault: SimulatedFault,
  model: SimulatedModel
): SimulatedFault => (faultsOf(model).includes(fault) ? fault : "none");
