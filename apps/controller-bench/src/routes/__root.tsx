import {
  HeadContent,
  Link,
  Outlet,
  ScriptOnce,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"
import type { ErrorComponentProps } from "@tanstack/react-router"

import { AppHeader } from "@/components/app-header"
import { Notice } from "@lab/ui/components/manual/notice"
import { SheetFrame } from "@lab/ui/components/manual/sheet-frame"
import { Button, buttonVariants } from "@lab/ui/components/button"
import { useControllerStream } from "@lab/controller/use-controller-stream"
import { useInputGuard } from "@/hooks/use-input-guard"
import { THEME_SCRIPT } from "@/stores/ui"

import appCss from "@lab/ui/globals.css?url"
import { cn } from "cn"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Bancada · Manual de serviço do DualShock 4" },
      {
        name: "description",
        content:
          "Testa cada botão, analógico e gatilho de um DualShock 4 e emite um laudo.",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
    ],
  }),
  notFoundComponent: NotFound,
  errorComponent: Failure,
  shellComponent: RootDocument,
  component: App,
})

function App() {
  useControllerStream()
  useInputGuard()
  return (
    <SheetFrame>
      <AppHeader />
      <Outlet />
    </SheetFrame>
  )
}

function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-start justify-center gap-5 paper-grid p-4 sm:p-10">
      <h1 className="type-poster text-6xl text-balance sm:text-8xl">
        Esta página não está no manual
      </h1>
      <Link to="/bench" className={cn(buttonVariants({ size: "lg" }))}>
        Voltar para a bancada
      </Link>
    </main>
  )
}

function Failure({ error, reset }: ErrorComponentProps) {
  return (
    <main className="flex flex-1 flex-col justify-center p-4 sm:p-10">
      <Notice
        kind="danger"
        role="alert"
        title="Esta página não abriu"
        actions={
          <Button size="lg" onClick={reset}>
            Tentar de novo
          </Button>
        }
      >
        <p>O servidor do laboratório respondeu com erro:</p>
        <pre className="overflow-x-auto type-reading text-sm">
          {error instanceof Error ? error.message : String(error)}
        </pre>
      </Notice>
    </main>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    // A classe do tema entra antes da hidratação, por isso o aviso é suprimido.
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <ScriptOnce>{THEME_SCRIPT}</ScriptOnce>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
