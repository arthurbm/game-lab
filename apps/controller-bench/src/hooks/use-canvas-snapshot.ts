import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

const SETTLE_MS = 1200;
/** An imperceptible opening, only so the scene has something to redraw. */
const NUDGE = 0.004;

/**
 * An image of the scene for printing. WebGL discards a frame once it is shown,
 * so the copy happens in the same task that draws it: a nudge on `explode`
 * forces a new frame, and `onFrame` copies it.
 */
export const useCanvasSnapshot = (
  container: RefObject<HTMLElement | null>,
  /** Changes when the drawing changes: the old image is no longer valid. */
  key: string
) => {
  const [image, setImage] = useState<{ key: string; url: string } | null>(null);
  const [nudge, setNudge] = useState<{ explode: number; key: string | null }>({
    explode: 0,
    key: null,
  });
  const pending = useRef<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setNudge((now) => ({ explode: now.explode === 0 ? NUDGE : 0, key }));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  // Only the nudge arms the copy, not mounting: before it the model may not
  // have loaded, and a frame with no change has already been discarded.
  useEffect(() => {
    pending.current = nudge.key;
  }, [nudge]);

  const onFrame = useCallback(() => {
    const armed = pending.current;
    if (armed === null) {
      return;
    }
    // Microtask: runs right after the draw, before the frame is shown.
    queueMicrotask(() => {
      const canvas = container.current?.querySelector("canvas");
      if (!canvas || pending.current !== armed) {
        return;
      }
      pending.current = null;
      setImage({ key: armed, url: canvas.toDataURL("image/png") });
    });
  }, [container]);

  return {
    explode: nudge.explode,
    onFrame,
    url: image?.key === key ? image.url : null,
  };
};
