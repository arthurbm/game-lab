import { ClientOnly } from "@tanstack/react-router"
import { Suspense, lazy } from "react"

import { useScenePalette } from "@/hooks/use-scene-palette"
import { cn } from "@/lib/utils"
import type { ControllerSceneProps } from "@/scene/contract"

// Só no navegador: a cena traz o Three.js.
const ControllerScene = lazy(() =>
  import("@/scene/controller-scene").then((module) => ({
    default: module.ControllerScene,
  }))
)

type DrawingProps = Omit<ControllerSceneProps, "palette">

function ThemedScene(props: DrawingProps) {
  return (
    <ControllerScene
      {...props}
      palette={useScenePalette()}
      className="size-full"
    />
  )
}

/** A cena 3D nas cores do tema. Preenche o elemento pai, que deve ser relative. */
export function ControllerDrawing({ className, ...props }: DrawingProps) {
  const loading = (
    <p className="flex size-full items-center justify-center p-6 text-base text-muted-foreground">
      Preparando o desenho…
    </p>
  )
  return (
    <div className={cn("absolute inset-0", className)}>
      <ClientOnly fallback={loading}>
        <Suspense fallback={loading}>
          <ThemedScene {...props} />
        </Suspense>
      </ClientOnly>
    </div>
  )
}
