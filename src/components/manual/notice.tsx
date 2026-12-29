import { cn } from "@/lib/utils"

const STRIPES = {
  note: "text-rule",
  attention: "text-signal",
  danger: "text-fault",
} as const

/** Quadro de aviso com faixa hachurada, para o que o leitor não pode pular. */
export function Notice({
  kind = "note",
  title,
  children,
  actions,
  className,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  kind?: keyof typeof STRIPES
  title: React.ReactNode
  actions?: React.ReactNode
}) {
  return (
    <section
      data-slot="notice"
      className={cn(
        "grid grid-cols-[auto_minmax(0,1fr)] border-2 border-rule bg-card text-card-foreground",
        className
      )}
      {...props}
    >
      <div
        aria-hidden
        className={cn("w-4 border-r-2 border-rule hatch sm:w-6", STRIPES[kind])}
      />
      <div className="flex flex-col gap-3 p-4 sm:p-5">
        <h2 className="type-plate text-lg text-balance sm:text-xl">{title}</h2>
        <div className="flex max-w-prose flex-col gap-2 text-base leading-relaxed">
          {children}
        </div>
        {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
      </div>
    </section>
  )
}
