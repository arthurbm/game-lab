import { cn } from "@/lib/utils"

/** "Fig. 1  Título", como nas legendas de um manual impresso. */
export function FigureCaption({
  figure,
  children,
  className,
}: {
  figure: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <p
      data-slot="figure-caption"
      className={cn("flex items-baseline gap-2 text-sm", className)}
    >
      <span className="type-plate text-xs whitespace-nowrap">
        Fig. {figure}
      </span>
      <span className="min-w-0">{children}</span>
    </p>
  )
}
