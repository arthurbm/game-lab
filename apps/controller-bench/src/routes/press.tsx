import { createFileRoute } from "@tanstack/react-router";
import { useShallow } from "zustand/react/shallow";

import type { SessionView } from "@/components/guided/running";
import { PressFinished } from "@/components/press/finished";
import { PressIdle } from "@/components/press/idle";
import { PressRunning } from "@/components/press/running";
import { useTestFeed } from "@/hooks/use-test-feed";
import { pageHead } from "@/lib/page-head";
import { m } from "@/paraglide/messages.js";
import { useTestStore } from "@/stores/test-session";

/**
 * The guided test with another face. It shares the test's store, so a test begun
 * there goes on here, and its report can be seen as a print.
 */
const EngravingPress = () => {
  useTestFeed();
  const stage = useTestStore((state) => state.stage);
  const action = useTestStore((state) => state.armed?.action);
  const report = useTestStore((state) => state.report);
  const info = useTestStore((state) => state.info);
  const session = useTestStore(
    useShallow(({ session: now }): SessionView | null =>
      now ? { index: now.index, results: now.results, steps: now.steps } : null
    )
  );

  if (stage === "idle" || action === "start") {
    return <PressIdle />;
  }
  if ((stage === "done" || action === "retest") && report) {
    return <PressFinished key={report.id} report={report} />;
  }
  if (!session || !info || session.index >= session.steps.length) {
    return null;
  }
  return <PressRunning session={session} info={info} />;
};

export const Route = createFileRoute("/press")({
  component: EngravingPress,
  head: () =>
    pageHead({
      description: m.press_meta_description(),
      path: "/press",
      title: m.press_meta_title(),
    }),
});
