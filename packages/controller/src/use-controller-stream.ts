import { useEffect } from "react";

import { startReading } from "./browser-manager";

let users = 0;
let stop: (() => void) | null = null;

const join = () => {
  users += 1;
  stop ??= startReading();
};

const leave = () => {
  users -= 1;
  if (users === 0) {
    stop?.();
    stop = null;
  }
};

/**
 * Connects the page to the controller and feeds useControllerStore. More than
 * one component may use it: they all share one reading.
 */
export const useControllerStream = (): void => {
  useEffect(() => {
    join();
    return leave;
  }, []);
};
