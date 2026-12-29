import { Link } from "@tanstack/react-router"
import { ContrastIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { useControllerStore } from "@/controller/store"
import { cn } from "@/lib/utils"
import { useUiStore } from "@/stores/ui"

const SECTIONS = [
  { to: "/", number: 1, label: "Bancada" },
  { to: "/teste", number: 2, label: "Teste guiado" },
  { to: "/laudos", number: 3, label: "Laudos" },
] as const

const STATUS = {
  connecting: "Procurando controle",
  connected: "Controle ligado",
  disconnected: "Sem controle",
}

function ConnectionLamp() {
  const status = useControllerStore((state) => state.connection.status)
  return (
    <p
      role="status"
      className="flex items-center gap-2 text-sm whitespace-nowrap"
    >
      <span
        aria-hidden
        className={cn(
          "size-3 rounded-full border-2 border-rule",
          status === "connected" && "bg-signal",
          status === "disconnected" && "hatch text-rule",
          status === "connecting" && "bg-rule/40 motion-safe:animate-pulse"
        )}
      />
      {STATUS[status]}
    </p>
  )
}

export function AppHeader() {
  const setTheme = useUiStore((state) => state.setTheme)
  const toggle = () =>
    setTheme(useUiStore.getState().theme === "dark" ? "light" : "dark")
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] border-b-2 border-rule lg:grid-cols-[minmax(0,1fr)_auto_auto] print:hidden">
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5 px-3 py-2 sm:px-4">
        <p className="type-plate text-base sm:text-lg">Manual de serviço</p>
        <ConnectionLamp />
      </div>
      <nav
        aria-label="Seções"
        className="col-span-2 row-start-2 grid grid-cols-3 border-t border-rule lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:flex lg:border-t-0 lg:border-l"
      >
        {SECTIONS.map(({ to, number, label }) => (
          <Link
            key={to}
            to={to}
            activeOptions={{ exact: to === "/" }}
            className="flex min-h-11 items-center justify-center gap-2 px-1.5 text-sm font-semibold -outline-offset-2 not-last:border-r not-last:border-rule hover:bg-accent focus-visible:outline-3 focus-visible:outline-ring aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground sm:px-5 sm:text-base"
          >
            <span aria-hidden className="type-reading text-xs">
              {number}
            </span>
            {label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center border-l border-rule px-2">
        <Button
          variant="ghost"
          size="icon-lg"
          aria-label="Trocar entre papel e cianótipo"
          title="Trocar entre papel e cianótipo"
          onClick={toggle}
        >
          <ContrastIcon />
        </Button>
      </div>
    </header>
  )
}
