import { Component, Suspense, lazy, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import type { ControllerSceneProps } from "./contract";

/** Faz da pose atual do controle a posição de descanso do desenho. */
export { recentreMotion } from "./motion-fusion";

// O renderizador só carrega no navegador; no servidor sai apenas a moldura.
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

const subscribe = () => () => {};

class DrawingBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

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
    <p
      role="status"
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
    </p>
  );

  return (
    <div
      className={className}
      style={{ position: "relative", overflow: "hidden" }}
    >
      {support === "missing" &&
        message(
          "O desenho 3D precisa de WebGL 2, que está desligado neste navegador. As leituras e o teste funcionam sem ele."
        )}
      {support === "ready" && (
        <DrawingBoundary
          fallback={message(
            "Não foi possível carregar o desenho do controle. As leituras e o teste funcionam sem ele."
          )}
        >
          <Suspense fallback={null}>
            <div
              role="img"
              aria-label="Desenho técnico do controle DualShock 4"
              style={{ position: "absolute", inset: 0 }}
            >
              <SceneCanvas {...props} />
            </div>
          </Suspense>
        </DrawingBoundary>
      )}
    </div>
  );
};
