import { useSyncExternalStore } from "react";

const subscribe = () => () => {
  // Hydration happens once: there is nothing to listen to.
};
const inBrowser = () => true;
const onServer = () => false;

/** false on the server and in the first render, so both produce the same HTML. */
export const useHydrated = () =>
  useSyncExternalStore(subscribe, inBrowser, onServer);
