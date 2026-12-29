import { ZapIcon } from "lucide-react"

import { TitleBlock, TitleCell } from "@/components/manual/title-block"
import type { ControllerInfo } from "@/controller/contract"
import { percent } from "@/lib/format"
import { cn } from "@/lib/utils"

function Battery({ battery }: { battery: ControllerInfo["battery"] }) {
  if (!battery) return "Sem leitura"
  const filled = Math.round(battery.level * 10)
  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <span aria-hidden className="flex gap-0.5 border border-rule p-0.5">
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={cn("h-2.5 w-1", i < filled ? "bg-rule" : "bg-rule/15")}
          />
        ))}
      </span>
      <span className="type-reading">{percent(battery.level)}</span>
      {battery.charging ? (
        <span className="inline-flex items-center gap-1 text-xs">
          <ZapIcon aria-hidden className="size-3" />
          carregando
        </span>
      ) : null}
    </span>
  )
}

/** Identificação do controle, no canto da folha. */
export function ControllerTitleBlock({
  info,
  children,
  className,
}: {
  info: ControllerInfo | null
  /** Células extras: data, número do laudo. */
  children?: React.ReactNode
  className?: string
}) {
  return (
    <TitleBlock className={cn("grid-cols-2", className)}>
      {children}
      <TitleCell label="Controle" className="col-span-2">
        {info?.name ?? "Nenhum ligado"}
      </TitleCell>
      <TitleCell label="Conexão">
        {info ? (info.connection === "usb" ? "Cabo USB" : "Bluetooth") : "–"}
      </TitleCell>
      <TitleCell label="Bateria">
        {info ? <Battery battery={info.battery} /> : "–"}
      </TitleCell>
      <TitleCell label="Hardware">
        <span className="type-reading">{info?.hardwareVersion ?? "–"}</span>
      </TitleCell>
      <TitleCell label="Firmware">
        <span className="type-reading">{info?.firmwareVersion ?? "–"}</span>
      </TitleCell>
    </TitleBlock>
  )
}
