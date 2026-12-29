import { useControllerStore } from "@lab/controller/store";
import { createFileRoute } from "@tanstack/react-router";

import { DriftPlate } from "@/components/checks/drift-plate";
import { SignalPlate } from "@/components/checks/signal-plate";
import { VibrationPlate } from "@/components/checks/vibration-plate";
import { ConnectionNotice } from "@/components/connection-notice";
import { SourceNote } from "@/components/source-note";
import { useChecksFeed } from "@/hooks/use-checks-feed";
import { pageHead } from "@/lib/page-head";
import { m } from "@/paraglide/messages.js";

const Checks = () => {
  useChecksFeed();
  const info = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info : null
  );
  return (
    <main className="flex flex-1 flex-col">
      <div className="@container flex flex-col gap-4 px-4 py-8 sm:px-8 lg:py-12">
        <h1 className="type-poster text-[clamp(3rem,13cqw,7rem)] text-balance">
          {m.tools_heading()}
        </h1>
        <p className="max-w-prose text-lg leading-relaxed">{m.tools_intro()}</p>
        <p className="max-w-prose text-base text-muted-foreground">
          {m.tools_intro_commands()}
        </p>
      </div>
      <ConnectionNotice className="mx-4 mb-8 sm:mx-8" />
      <SourceNote className="border-t" />
      <DriftPlate info={info} />
      <SignalPlate info={info} />
      <VibrationPlate
        key={info ? `${info.source}:${info.name}` : "none"}
        info={info}
      />
    </main>
  );
};

export const Route = createFileRoute("/checks")({
  component: Checks,
  head: () =>
    pageHead({
      description: m.tools_meta_description(),
      path: "/checks",
      title: m.tools_meta_title(),
    }),
});
