import { useCallback, useEffect, useMemo, useRef } from "react"
import type { RefObject } from "react"

import { cn } from "@/lib/utils"

export type CalloutSide = "left" | "right" | "top" | "bottom"

export interface CalloutAnchor {
  x: number
  y: number
  visible: boolean
}

interface LabelBox {
  x: number
  y: number
}

export interface CalloutApi {
  /** Área que contém o desenho e as etiquetas. */
  stageRef: RefObject<HTMLDivElement | null>
  /** Elemento do desenho: as âncoras são relativas ao canto dele. */
  drawingRef: RefObject<HTMLDivElement | null>
  linesRef: RefObject<SVGSVGElement | null>
  /** Chame a cada quadro. Escreve no SVG, sem re-render. */
  update: (anchors: Partial<Record<string, CalloutAnchor>>) => void
}

/** Liga etiquetas `CalloutLabel` a pontos de um desenho que se move. */
export function useCallouts(): CalloutApi {
  const stageRef = useRef<HTMLDivElement>(null)
  const drawingRef = useRef<HTMLDivElement>(null)
  const linesRef = useRef<SVGSVGElement>(null)
  const boxes = useRef<Map<string, LabelBox> | null>(null)
  const offset = useRef({ x: 0, y: 0 })

  const measure = useCallback(() => {
    const stage = stageRef.current
    if (!stage) return
    const origin = stage.getBoundingClientRect()
    const drawing = drawingRef.current?.getBoundingClientRect() ?? origin
    offset.current = { x: drawing.x - origin.x, y: drawing.y - origin.y }
    const next = new Map<string, LabelBox>()
    stage.querySelectorAll<HTMLElement>("[data-callout]").forEach((label) => {
      const rect = label.getBoundingClientRect()
      if (rect.width === 0) return
      const side = label.dataset.side as CalloutSide
      next.set(label.dataset.callout ?? "", {
        x:
          (side === "left"
            ? rect.right
            : side === "right"
              ? rect.left
              : rect.x + rect.width / 2) - origin.x,
        y:
          (side === "top"
            ? rect.bottom
            : side === "bottom"
              ? rect.top
              : rect.y + rect.height / 2) - origin.y,
      })
    })
    boxes.current = next
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const forget = () => {
      boxes.current = null
    }
    const resize = new ResizeObserver(forget)
    resize.observe(stage)
    const mutation = new MutationObserver(forget)
    mutation.observe(stage, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-callout"],
    })
    void document.fonts.ready.then(forget)
    return () => {
      resize.disconnect()
      mutation.disconnect()
    }
  }, [])

  const update = useCallback<CalloutApi["update"]>(
    (anchors) => {
      if (!boxes.current) measure()
      const svg = linesRef.current
      if (!svg || !boxes.current) return
      for (const line of svg.children) {
        const id = (line as SVGElement).dataset.line ?? ""
        const box = boxes.current.get(id)
        const anchor = anchors[id]
        if (!box || !anchor) {
          line.setAttribute("visibility", "hidden")
          continue
        }
        const ax = anchor.x + offset.current.x
        const ay = anchor.y + offset.current.y
        const side = (line as SVGElement).dataset.side as CalloutSide
        const elbow = 18
        const bend =
          side === "left"
            ? `H${(box.x + elbow).toFixed(1)}`
            : side === "right"
              ? `H${(box.x - elbow).toFixed(1)}`
              : side === "top"
                ? `V${(box.y + elbow / 2).toFixed(1)}`
                : `V${(box.y - elbow / 2).toFixed(1)}`
        const d = `M${box.x.toFixed(1)} ${box.y.toFixed(1)}${bend}L${ax.toFixed(1)} ${ay.toFixed(1)}`
        line.setAttribute("visibility", "visible")
        line.toggleAttribute("data-behind", !anchor.visible)
        for (const path of line.querySelectorAll("path"))
          path.setAttribute("d", d)
        const end = line.querySelector("circle")
        end?.setAttribute("cx", ax.toFixed(1))
        end?.setAttribute("cy", ay.toFixed(1))
      }
    },
    [measure]
  )

  return useMemo(() => ({ stageRef, drawingRef, linesRef, update }), [update])
}

/** Camada das linhas de chamada. Filhos: CalloutLine. */
export function CalloutLines({
  api,
  children,
  className,
}: {
  api: CalloutApi
  children: React.ReactNode
  className?: string
}) {
  return (
    <svg
      ref={api.linesRef}
      aria-hidden
      className={cn(
        "pointer-events-none absolute inset-0 size-full overflow-visible",
        className
      )}
    >
      {children}
    </svg>
  )
}

/** Linha de uma etiqueta. Peça atrás do desenho vira linha tracejada. */
export function CalloutLine({
  id,
  side,
  active = false,
}: {
  id: string
  side: CalloutSide
  active?: boolean
}) {
  return (
    <g
      data-line={id}
      data-side={side}
      data-active={active || undefined}
      visibility="hidden"
      className="group/line"
    >
      {/* Contorno na cor do papel, para a linha ler sobre o desenho. */}
      <path fill="none" className="stroke-background/70" strokeWidth={4} />
      <path
        fill="none"
        className="stroke-rule [stroke-width:1.1] group-data-behind/line:[stroke-dasharray:4_4] group-data-active/line:stroke-signal group-data-active/line:[stroke-width:3]"
      />
      <circle
        r={3}
        className="fill-background stroke-rule [stroke-width:1.4] group-data-active/line:fill-signal"
      />
    </g>
  )
}

/** Número de posição dentro de um círculo, como na relação de peças. */
export function Balloon({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-current type-reading text-xs leading-none",
        className
      )}
    >
      {children}
    </span>
  )
}

/** Etiqueta de uma peça, acesa quando `active`. */
export function CalloutLabel({
  id,
  side,
  position,
  children,
  reading,
  active = false,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "id"> & {
  id: string
  side: CalloutSide
  position: React.ReactNode
  reading?: React.ReactNode
  active?: boolean
}) {
  return (
    <div
      data-callout={id}
      data-side={side}
      data-active={active || undefined}
      className={cn(
        "flex items-center gap-2 border border-rule bg-background px-1.5 py-1 text-sm leading-tight data-active:bg-signal data-active:text-signal-foreground",
        side === "right" && "flex-row-reverse",
        className
      )}
      {...props}
    >
      <Balloon>{position}</Balloon>
      <span
        className={cn(
          "min-w-0 flex-1 font-semibold",
          side === "right" && "text-right"
        )}
      >
        {children}
      </span>
      {reading ? (
        <span className="type-reading text-xs whitespace-nowrap">
          {reading}
        </span>
      ) : null}
    </div>
  )
}
