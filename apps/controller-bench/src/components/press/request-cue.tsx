import { useControllerStore } from "@lab/controller/store";
import { cn } from "cn";
import { useEffect, useRef } from "react";

import { useIsSimulated } from "@/hooks/use-is-simulated";
import { m } from "@/paraglide/messages.js";
import { useTestStore } from "@/stores/test-session";

const ORDERS = {
  press: m.press_cue_press,
  release: m.press_cue_release,
  wait: m.press_cue_wait,
};
/** What the simulated controller is doing, for somebody who only watches. */
const STATES = {
  press: m.press_sim_cue_press,
  release: m.press_sim_cue_release,
  wait: m.press_sim_cue_wait,
};

/** The one word to act on. It matters more than the time that is left. */
export const RequestCue = () => {
  const simulated = useIsSimulated();
  const waiting = useTestStore((state) => state.session?.waitingRelease);
  const held = useControllerStore((state) =>
    Object.values(state.frame.buttons).some(Boolean)
  );
  const settling = held ? "release" : "wait";
  const cue = waiting ? settling : "press";
  return (
    <p
      // Announced as a sentence by the log, not word by word.
      aria-hidden
      className={cn(
        "type-poster text-[clamp(2.25rem,11cqw,4.5rem)] whitespace-nowrap",
        cue === "wait" && "text-muted-foreground"
      )}
    >
      {(simulated ? STATES : ORDERS)[cue]()}
    </p>
  );
};

/** How long the request stays open. Thin and in plain ink: nothing to race. */
export const RequestTime = () => {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const draw = () => {
      const left = useTestStore.getState().session?.pulse?.timeLeft ?? 1;
      if (bar.current) {
        bar.current.style.transform = `scaleX(${left})`;
      }
    };
    draw();
    return useTestStore.subscribe(draw);
  }, []);
  return (
    <div aria-hidden className="h-1 bg-rule/15">
      <div ref={bar} className="h-full origin-left bg-rule/50" />
    </div>
  );
};
