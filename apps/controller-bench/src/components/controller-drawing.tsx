import { ClientOnly } from "@tanstack/react-router";
import { cn } from "cn";
import { Suspense, lazy } from "react";

import { useScenePalette } from "@/hooks/use-scene-palette";
import { m } from "@/paraglide/messages";
import type { ControllerSceneProps } from "@/scene/contract";

// Browser only: the scene brings Three.js.
const ControllerScene = lazy(() =>
  import("@/scene/controller-scene").then((module) => ({
    default: module.ControllerScene,
  }))
);

type DrawingProps = Omit<ControllerSceneProps, "palette">;

const ThemedScene = (props: DrawingProps) => (
  <ControllerScene
    {...props}
    palette={useScenePalette()}
    className="size-full"
  />
);

/** The 3D scene in the theme's colours. Fills its parent, which must be relative. */
export const ControllerDrawing = ({ className, ...props }: DrawingProps) => {
  const loading = (
    <p className="flex size-full items-center justify-center p-6 text-base text-muted-foreground">
      {m.scene_loading()}
    </p>
  );
  return (
    <div className={cn("absolute inset-0", className)}>
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <ThemedScene {...props} />
        </Suspense>
      </ClientOnly>
    </div>
  );
};
