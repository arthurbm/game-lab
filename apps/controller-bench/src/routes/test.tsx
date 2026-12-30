import type {
  ButtonId,
  ControllerInfo,
  ControllerModel,
} from "@lab/controller/contract";
import { useControllerStore } from "@lab/controller/store";
import { Button, buttonVariants } from "@lab/ui/components/button";
import { Link, createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";
import { useShallow } from "zustand/react/shallow";

import { ButtonPanel, PanelKey } from "@/components/bench/button-panel";
import { ConnectionNotice } from "@/components/connection-notice";
import { ControllerDrawing } from "@/components/controller-drawing";
import { Finished } from "@/components/guided/finished";
import { Running } from "@/components/guided/running";
import type { SessionView } from "@/components/guided/running";
import { SourceNote } from "@/components/source-note";
import { usePressed } from "@/hooks/use-button-state";
import { useIsSimulated } from "@/hooks/use-is-simulated";
import { useLastController } from "@/hooks/use-last-controller";
import { useTestFeed } from "@/hooks/use-test-feed";
import { pageHead } from "@/lib/page-head";
import { m } from "@/paraglide/messages.js";
import { hasModel } from "@/scene/models";
import { useTestStore } from "@/stores/test-session";

/** Shows that the controller responds before the test starts. No counts yet. */
const LivePanelButton = ({
  button,
  model,
}: {
  button: ButtonId;
  model: ControllerModel;
}) => <PanelKey button={button} model={model} active={usePressed(button)} />;

const LivePanel = ({ info }: { info: ControllerInfo }) => (
  <ButtonPanel
    buttons={info.capabilities.buttons}
    renderKey={(button) => (
      <LivePanelButton key={button} button={button} model={info.model} />
    )}
    className="p-4 sm:p-8"
  />
);

const idleTitle = (connected: boolean, armed: boolean, simulated: boolean) => {
  if (!connected) {
    // The notice below already says what to press.
    return m.shell_section_test();
  }
  if (simulated) {
    return m.press_sim_ready();
  }
  return armed ? m.bench_guided_let_go() : m.bench_guided_start_title();
};

const Idle = () => {
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  const last = useLastController();
  const armed = useTestStore((state) => state.stage === "armed");
  const simulated = useIsSimulated();
  const run = useTestStore((state) => state.run);
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="@container flex min-w-0 flex-col justify-center gap-6 p-4 sm:p-8 lg:border-r lg:border-rule">
        <h1 className="type-poster text-[clamp(3.25rem,17cqw,8rem)] text-balance">
          {idleTitle(connected, armed, simulated)}
        </h1>
        {connected ? (
          <>
            <div className="flex max-w-prose flex-col gap-3 text-lg leading-relaxed">
              {simulated ? (
                <p>{m.press_sim_ready_text()}</p>
              ) : (
                <>
                  <p>{m.bench_guided_intro_pace()}</p>
                  <p>{m.bench_guided_intro_fault()}</p>
                </>
              )}
            </div>
            <div>
              <Button variant="outline" size="lg" onClick={() => run("start")}>
                {m.bench_guided_start_mouse()}
              </Button>
            </div>
            <SourceNote className="border" />
          </>
        ) : (
          <ConnectionNotice />
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-4">
          <Link
            to="/press"
            className={cn(buttonVariants({ size: "lg", variant: "outline" }))}
          >
            {m.press_link_start()}
          </Link>
          <p className="min-w-0 flex-1 basis-56 text-base">
            {m.press_link_start_text()}
          </p>
        </div>
      </section>
      <div className="relative flex min-h-72 flex-col justify-center paper-grid max-lg:border-t max-lg:border-rule">
        {!last || hasModel(last.model) ? (
          <ControllerDrawing view="live" />
        ) : (
          <LivePanel info={last} />
        )}
      </div>
    </main>
  );
};

const GuidedTest = () => {
  useTestFeed();
  const stage = useTestStore((state) => state.stage);
  const action = useTestStore((state) => state.armed?.action);
  const report = useTestStore((state) => state.report);
  // Only what changes per step: deadline and progress go through refs.
  const session = useTestStore(
    useShallow(({ session: now }): SessionView | null =>
      now ? { index: now.index, results: now.results, steps: now.steps } : null
    )
  );

  if (stage === "idle" || action === "start") {
    return <Idle />;
  }
  if ((stage === "done" || action === "retest") && report) {
    return <Finished key={report.id} report={report} />;
  }
  if (!session || session.index >= session.steps.length) {
    return null;
  }
  return <Running session={session} />;
};

export const Route = createFileRoute("/test")({
  component: GuidedTest,
  head: () =>
    pageHead({
      description: m.bench_guided_meta_description(),
      path: "/test",
      title: m.bench_guided_meta_title(),
    }),
});
