import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { Link, useLocation } from "@tanstack/react-router";
import { cn } from "cn";
import { ContrastIcon } from "lucide-react";

import { m } from "@/paraglide/messages.js";
import { useUiStore } from "@/stores/ui";

import { LanguageSwitch } from "./language-switch";
import { LiveSourceTag } from "./source-tag";

const SECTIONS = [
  { label: m.shell_section_bench, number: 1, to: "/bench" },
  { label: m.tools_section, number: 2, to: "/checks" },
  { label: m.shell_section_test, number: 3, to: "/test" },
  { label: m.shell_section_reports, number: 4, to: "/reports" },
] as const;

const STATUS = {
  connected: m.shell_status_connected,
  connecting: m.shell_status_connecting,
  disconnected: m.shell_status_disconnected,
};

const ConnectionLamp = () => {
  const status = useControllerStore((state) => state.connection.status);
  const onLanding = useLocation({ select: ({ pathname }) => pathname === "/" });
  const simulated = useControllerStore(
    ({ connection }) =>
      connection.status === "connected" &&
      connection.info.source === "simulator"
  );
  if (simulated && onLanding) {
    // The drawing says it, right where the readings are.
    return null;
  }
  return (
    <output className="flex items-center gap-2 text-sm whitespace-nowrap">
      <span
        aria-hidden
        className={cn(
          "size-3 rounded-full border-2 border-rule",
          status === "connected" && "bg-signal",
          status === "disconnected" && "hatch text-rule",
          status === "connecting" && "bg-rule/40 motion-safe:animate-pulse"
        )}
      />
      {simulated ? null : STATUS[status]()}
      <LiveSourceTag />
    </output>
  );
};

const toggleTheme = () => {
  const { theme, setTheme } = useUiStore.getState();
  setTheme(theme === "dark" ? "light" : "dark");
};

export const AppHeader = () => (
  <header className="grid grid-cols-[minmax(0,1fr)_auto] border-b-2 border-rule lg:grid-cols-[minmax(0,1fr)_auto_auto] print:hidden">
    <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-0.5 px-3 py-2 sm:px-4">
      <Link
        to="/"
        className="type-plate text-base underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-ring sm:text-lg"
      >
        {m.shell_brand()}
      </Link>
      <ConnectionLamp />
    </div>
    <nav
      aria-label={m.shell_sections()}
      className="col-span-2 row-start-2 grid grid-cols-4 border-t border-rule lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:flex lg:border-t-0 lg:border-l"
    >
      {SECTIONS.map(({ to, number, label }) => (
        <Link
          key={to}
          to={to}
          className="flex min-h-11 items-center justify-center gap-2 px-1 text-center text-sm leading-tight font-semibold -outline-offset-2 not-last:border-r not-last:border-rule hover:bg-accent focus-visible:outline-3 focus-visible:outline-ring aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground sm:px-5 sm:text-base"
        >
          <span aria-hidden className="type-reading text-xs max-sm:hidden">
            {number}
          </span>
          {label()}
        </Link>
      ))}
    </nav>
    <div className="flex items-center gap-1 border-l border-rule px-2">
      <LanguageSwitch />
      <Button
        variant="ghost"
        size="icon-lg"
        aria-label={m.shell_theme_toggle()}
        title={m.shell_theme_toggle()}
        onClick={toggleTheme}
      >
        <ContrastIcon />
      </Button>
    </div>
  </header>
);
