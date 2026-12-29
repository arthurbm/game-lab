import { Component, Suspense, lazy, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import { m } from "@/paraglide/messages";

import type { ControllerSceneProps, ScenePalette } from "./contract";
import { sceneModel } from "./models";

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

interface BoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
  /** Another drawing deserves its own chance, on the same canvas. */
  drawing: string;
}

class DrawingBoundary extends Component<
  BoundaryProps,
  { failed: boolean; drawing: string }
> {
  constructor(props: BoundaryProps) {
    super(props);
    this.state = { drawing: props.drawing, failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  static getDerivedStateFromProps(
    { drawing }: BoundaryProps,
    state: { drawing: string }
  ) {
    return drawing === state.drawing ? null : { drawing, failed: false };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Sits at the bottom: the static drawing stays in sight above it. */
const Message = ({
  children,
  palette,
}: {
  children: string;
  palette: ScenePalette;
}) => (
  <output
    style={{
      background: palette.paper,
      color: palette.ink,
      fontSize: "0.875rem",
      inset: "auto 0 0",
      margin: 0,
      padding: "0.5rem 1.5rem",
      position: "absolute",
      textAlign: "center",
      textWrap: "balance",
    }}
  >
    {children}
  </output>
);

export const ControllerScene = ({
  className,
  model = "dualshock4",
  ...props
}: ControllerSceneProps & {
  /** Called once, when the drawing first reaches the screen. */
  onReady?: () => void;
}) => {
  const support = useSyncExternalStore(
    subscribe,
    () => (hasWebGL() ? "ready" : "missing"),
    () => "pending"
  );
  const spec = sceneModel(model);
  const { palette } = props;

  return (
    <div
      className={className}
      style={{ overflow: "hidden", position: "relative" }}
    >
      {!spec && <Message palette={palette}>{m.scene_no_model()}</Message>}
      {spec && support === "missing" && (
        <Message palette={palette}>{m.scene_no_webgl()}</Message>
      )}
      {spec && support === "ready" && (
        <DrawingBoundary
          drawing={spec.id}
          fallback={<Message palette={palette}>{m.scene_failed()}</Message>}
        >
          <Suspense fallback={null}>
            <SceneCanvas {...props} spec={spec} />
          </Suspense>
        </DrawingBoundary>
      )}
    </div>
  );
};
