import { stepVerdict } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import type { Results, Step } from "./contract";
import { formatAxis, formatPercent } from "./format";

/** What was measured, in one line, with the numbers behind the verdict. */
export const measurement = (step: Step, results: Results): string => {
  if (step.kind === "rest" || stepVerdict(step, results) === "untested") {
    return m.reports_measure_none();
  }
  if (step.kind === "button") {
    const { answered, asked, bounces, stuck } = results.buttons[step.button];
    return [
      m.reports_measure_button({ answered, asked }),
      bounces > 0 && m.reports_measure_bounces({ count: bounces }),
      stuck && m.reports_measure_stuck(),
    ]
      .filter(Boolean)
      .join(", ");
  }
  if (step.kind === "trigger") {
    const { max, rest } = results.triggers[step.trigger];
    return m.reports_measure_trigger({
      max: formatPercent(max),
      rest: formatPercent(rest),
    });
  }
  if (step.kind === "touchpad") {
    return m.reports_measure_touchpad({
      coverage: formatPercent(results.touchpad.coverage),
    });
  }
  const { range, rest } = results.sticks[step.stick];
  return m.reports_measure_stick({
    maxX: formatAxis(range.maxX),
    maxY: formatAxis(range.maxY),
    minX: formatAxis(range.minX),
    minY: formatAxis(range.minY),
    noise: formatPercent(rest.noise),
    x: formatAxis(rest.x),
    y: formatAxis(rest.y),
  });
};
