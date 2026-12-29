/** Read when a movement is about to start, so a change applies at once. */
export const prefersStill = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
