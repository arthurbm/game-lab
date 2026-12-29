import { cn } from "@/lib/utils"

const COLUMNS = ["1", "2", "3", "4", "5", "6", "7", "8"]
const ROWS = ["A", "B", "C", "D", "E", "F"]

function Refs({
  labels,
  axis,
  className,
}: {
  labels: Array<string>
  axis: "x" | "y"
  className?: string
}) {
  return (
    <div
      aria-hidden
      className={cn(
        "flex text-xs leading-none text-muted-foreground select-none",
        axis === "y" && "flex-col",
        className
      )}
    >
      {labels.map((label) => (
        <span
          key={label}
          className={cn(
            "flex flex-1 items-center justify-center border-rule/60",
            axis === "x" ? "h-5 not-last:border-r" : "w-5 not-last:border-b"
          )}
        >
          {label}
        </span>
      ))}
    </div>
  )
}

/** Folha com moldura dupla e referências de grade, como em desenho técnico. */
export function SheetFrame({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      data-slot="sheet-frame"
      className="flex min-h-svh flex-col p-1.5 md:p-3 print:min-h-0 print:p-0"
    >
      <div className="grid flex-1 grid-cols-[minmax(0,1fr)] border border-rule/60 md:grid-cols-[auto_minmax(0,1fr)_auto] md:grid-rows-[auto_1fr_auto] print:border-0">
        <Refs
          labels={COLUMNS}
          axis="x"
          className="hidden md:col-start-2 md:flex print:hidden"
        />
        <Refs
          labels={ROWS}
          axis="y"
          className="hidden md:row-start-2 md:flex print:hidden"
        />
        <div
          className={cn(
            "flex min-w-0 flex-col border-rule md:col-start-2 md:row-start-2 md:border-2 print:border-0",
            className
          )}
        >
          {children}
        </div>
        <Refs
          labels={ROWS}
          axis="y"
          className="hidden md:col-start-3 md:row-start-2 md:flex print:hidden"
        />
        <Refs
          labels={COLUMNS}
          axis="x"
          className="hidden md:col-start-2 md:row-start-3 md:flex print:hidden"
        />
      </div>
    </div>
  )
}
