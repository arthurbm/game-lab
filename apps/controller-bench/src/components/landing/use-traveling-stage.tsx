import { useEffect, useMemo } from "react";
import type { ReactNode, RefObject } from "react";
import { createPortal } from "react-dom";

import { useHydrated } from "@/hooks/use-hydrated";

/**
 * Renders `stage` once and moves it between two places of the page. The canvas,
 * its WebGL context and its state travel along, which two copies could not do.
 */
export const useTravelingStage = (
  place: RefObject<HTMLElement | null>,
  stage: ReactNode
): ReactNode => {
  const hydrated = useHydrated();
  const host = useMemo(() => {
    if (!hydrated) {
      return null;
    }
    const element = document.createElement("div");
    element.style.cssText = "position:absolute;inset:0";
    return element;
  }, [hydrated]);
  useEffect(() => {
    if (host && place.current && host.parentElement !== place.current) {
      place.current.append(host);
    }
  });
  return host ? createPortal(stage, host) : null;
};
