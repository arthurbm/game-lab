import { Component, Suspense, lazy, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { m } from "@/paraglide/messages";

import type { ControllerSceneProps } from "./contract";

/** Makes the controller's current pose the drawing's rest position. */
export { recentreMotion } from "./motion-fusion";

// The renderer loads only in the browser; the server sends just the frame.
const SceneCanvas = lazy(() => import("./scene-canvas"));

let webgl: boolean | null = null;
const hasWebGL = () => {
  if (webgl === null) {
    const context = document.createElement("canvas").getContext("webgl2");
    webgl = context !== null;
    context?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  return webgl;
};

const unsubscribe = () => {
  // WebGL support never changes, so there is nothing to stop listening to.
};
const subscribe = () => unsubscribe;

class DrawingBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  constructor(props: { fallback: ReactNode; children: ReactNode }) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export const ControllerScene = ({
  className,
  ...props
}: ControllerSceneProps) => {
  const support = useSyncExternalStore(
    subscribe,
    () => (hasWebGL() ? "ready" : "missing"),
    () => "pending"
  );
  const message = (text: string) => (
    <output
      style={{
        position: "absolute",
        inset: 0,
        display: "grid",
        placeItems: "center",
        margin: 0,
        padding: "1.5rem",
        textAlign: "center",
        color: props.palette.ink,
      }}
    >
      {text}
    </output>
  );

  return (
    <div
      className={className}
      style={{ position: "relative", overflow: "hidden" }}
    >
      {support === "missing" && message(m.scene_no_webgl())}
      {support === "ready" && (
        <DrawingBoundary fallback={message(m.scene_failed())}>
          <Suspense fallback={null}>
            <figure
              aria-label={m.scene_label({ model: "DualShock 4" })}
              style={{ inset: 0, margin: 0, position: "absolute" }}
            >
              <SceneCanvas {...props} />
            </figure>
          </Suspense>
        </DrawingBoundary>
      )}
    </div>
  );
};
