import { MAX_RUMBLE_MS, rumble, stopRumble } from "@lab/controller/rumble";
import type { RumbleResult } from "@lab/controller/rumble";
import { useEffect, useRef, useState } from "react";

import { STRENGTHS } from "@/checks/vibration";
import type { MotorChoice } from "@/checks/vibration";

export interface Vibration {
  /** What is vibrating now. */
  running: MotorChoice | null;
  /** The last request that ended, and how. */
  last: { motors: MotorChoice; result: RumbleResult } | null;
  /** Call it straight from a click. */
  start: (motors: MotorChoice) => Promise<void>;
  stop: () => void;
}

/** With `simulated`, only the drawing vibrates: nothing is sent anywhere. */
export const useVibration = (simulated: boolean): Vibration => {
  const [running, setRunning] = useState<MotorChoice | null>(null);
  const [last, setLast] = useState<Vibration["last"]>(null);
  /** Counts requests, so one that was replaced does not report its end. */
  const request = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Leaving the page or changing controllers stops the motors.
  useEffect(
    () => () => {
      request.current += 1;
      clearTimeout(timer.current);
      void stopRumble();
    },
    []
  );

  const end = (motors: MotorChoice, result: RumbleResult) => {
    setRunning(null);
    setLast({ motors, result });
  };

  const start = async (motors: MotorChoice) => {
    request.current += 1;
    const mine = request.current;
    clearTimeout(timer.current);
    setRunning(motors);
    setLast(null);
    if (simulated) {
      timer.current = setTimeout(() => end(motors, "done"), MAX_RUMBLE_MS);
      return;
    }
    const result = await rumble({
      ...STRENGTHS[motors],
      durationMs: MAX_RUMBLE_MS,
    });
    if (mine === request.current) {
      end(motors, result);
    }
  };

  const stop = () => {
    if (simulated && running) {
      clearTimeout(timer.current);
      end(running, "done");
    } else {
      void stopRumble();
    }
  };

  return { last, running, start, stop };
};
