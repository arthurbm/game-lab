import { setTimeout } from "node:timers/promises";

/** Test helper: waits for a condition, however busy the machine is. */
export const until = async (condition: () => boolean): Promise<void> => {
  const deadline = performance.now() + 4000;
  while (!condition()) {
    if (performance.now() > deadline) {
      throw new Error(`Still not true: ${condition}`);
    }
    // Each check depends on what happened since the previous one.
    // oxlint-disable-next-line no-await-in-loop
    await setTimeout(1);
  }
};
