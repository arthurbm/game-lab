import { useControllerStore } from "@lab/controller/store";
import { cn } from "cn";
import { Suspense, lazy, useEffect, useRef, useState } from "react";

import { useScenePalette } from "@/hooks/use-scene-palette";
import { m } from "@/paraglide/messages";
import type { ControllerSceneProps } from "@/scene/contract";
import { ControllerStill } from "@/scene/controller-still";
import { sceneModel } from "@/scene/models";

// Browser only: the scene brings Three.js.
const ControllerScene = lazy(() =>
  import("@/scene/controller-scene").then((module) => ({
    default: module.ControllerScene,
  }))
);

type DrawingProps = Omit<ControllerSceneProps, "palette">;

const ThemedScene = (props: DrawingProps & { onReady: () => void }) => (
  <ControllerScene
    {...props}
    palette={useScenePalette()}
    className="size-full"
  />
);

/** True from the first time the element comes near the window. */
const useNear = () => {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (near || !element) {
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true);
        }
      },
      { rootMargin: "400px" }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [near]);
  return { near, ref };
};

/**
 * The 3D scene in the theme's colours. Fills its parent, which must be relative.
 * A light static drawing stands in until the scene is ready. `model` follows the
 * connected controller unless given.
 */
export const ControllerDrawing = ({
  className,
  model,
  ...props
}: DrawingProps) => {
  const connected = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info.model : "dualshock4"
  );
  const drawn = model ?? connected;
  const spec = sceneModel(drawn);
  const { near, ref } = useNear();
  const [ready, setReady] = useState(false);

  return (
    <figure
      ref={ref}
      aria-label={spec ? m.scene_label({ model: spec.name }) : undefined}
      className={cn("absolute inset-0 m-0", className)}
    >
      {spec && (
        <ControllerStill
          model={spec.id}
          className={cn(
            "absolute inset-0 size-full motion-safe:transition-opacity",
            ready && "opacity-0"
          )}
        />
      )}
      {near && (
        <Suspense fallback={null}>
          <ThemedScene
            {...props}
            model={drawn}
            onReady={() => setReady(true)}
          />
        </Suspense>
      )}
    </figure>
  );
};
