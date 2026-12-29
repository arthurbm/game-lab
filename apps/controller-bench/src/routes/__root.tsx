import { useControllerStream } from "@lab/controller/use-controller-stream";
import { Button, buttonVariants } from "@lab/ui/components/button";
import { Notice } from "@lab/ui/components/manual/notice";
import { SheetFrame } from "@lab/ui/components/manual/sheet-frame";
import {
  HeadContent,
  Link,
  Outlet,
  ScriptOnce,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";
import { cn } from "cn";

import { AppHeader } from "@/components/app-header";
import { useInputGuard } from "@/hooks/use-input-guard";
import { m } from "@/paraglide/messages.js";
import { getLocale } from "@/paraglide/runtime.js";
import { THEME_SCRIPT } from "@/stores/ui";

import appCss from "@lab/ui/globals.css?url";

const App = () => {
  useControllerStream();
  useInputGuard();
  return (
    <SheetFrame>
      <AppHeader />
      <Outlet />
    </SheetFrame>
  );
};

const NotFound = () => (
  <main className="flex flex-1 flex-col items-start justify-center gap-5 paper-grid p-4 sm:p-10">
    <h1 className="type-poster text-6xl text-balance sm:text-8xl">
      {m.shell_not_found_title()}
    </h1>
    <Link to="/bench" className={cn(buttonVariants({ size: "lg" }))}>
      {m.shell_not_found_back()}
    </Link>
  </main>
);

const Failure = ({ error, reset }: ErrorComponentProps) => (
  <main className="flex flex-1 flex-col justify-center p-4 sm:p-10">
    <Notice
      kind="danger"
      role="alert"
      title={m.shell_error_title()}
      actions={
        <Button size="lg" onClick={reset}>
          {m.shell_error_retry()}
        </Button>
      }
    >
      <p>{m.shell_error_how()}</p>
      <pre className="overflow-x-auto type-reading text-sm">
        {error instanceof Error ? error.message : String(error)}
      </pre>
    </Notice>
  </main>
);

const RootDocument = ({ children }: { children: React.ReactNode }) => (
  // The theme class is set before hydration, so the warning is suppressed.
  <html lang={getLocale()} suppressHydrationWarning>
    <head>
      <HeadContent />
    </head>
    <body>
      <ScriptOnce>{THEME_SCRIPT}</ScriptOnce>
      {children}
      <Scripts />
    </body>
  </html>
);

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      // Defaults: each route replaces them through pageHead.
      { title: m.shell_product() },
      { name: "description", content: m.shell_meta_description() },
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
});
