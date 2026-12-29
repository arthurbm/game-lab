import { useSyncExternalStore } from "react";

/** Follows a media query. `initial` is the answer on the server. */
export const useMediaQuery = (query: string, initial = false): boolean =>
  useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => initial
  );
