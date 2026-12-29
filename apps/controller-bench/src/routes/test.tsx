import { useControllerStore } from "@lab/controller/store";
import { Button } from "@lab/ui/components/button";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";

import { ConnectionNotice } from "@/components/connection-notice";
import { ControllerDrawing } from "@/components/controller-drawing";
import { Finished } from "@/components/guided/finished";
import { Running } from "@/components/guided/running";
import { useTestStore } from "@/stores/test-session";

/** Liga o teste à leitura. Aqui passa todo frame, não só um por quadro da tela. */
const useTestFeed = () => {
  useEffect(() => {
    const unsubscribe = useControllerStore.subscribe((state, previous) => {
      const test = useTestStore.getState();
      if (
        state.connection !== previous.connection &&
        state.connection.status !== "connected"
      ) {
        test.pause("disconnect");
      }
      if (state.frame !== previous.frame && state.frame.t > 0) {
        test.feed(state.frame, previous.frame);
      }
    });
    return () => {
      unsubscribe();
      // Saiu da página no meio: o teste espera onde parou.
      useTestStore.getState().pause("user");
    };
  }, []);
};

const Idle = () => {
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  const armed = useTestStore((state) => state.stage === "armed");
  const run = useTestStore((state) => state.run);
  return (
    <main className="grid flex-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <section className="@container flex min-w-0 flex-col justify-center gap-6 p-4 sm:p-8 lg:border-r lg:border-rule">
        <h1 className="type-poster text-[clamp(3.25rem,17cqw,8rem)] text-balance">
          {armed ? "Agora solte" : "Aperte qualquer botão para começar"}
        </h1>
        {connected ? (
          <>
            <div className="flex max-w-prose flex-col gap-3 text-lg leading-relaxed">
              <p>
                O teste pede uma peça por vez e avança sozinho. Leva uns três
                minutos, e você não precisa do mouse.
              </p>
              <p>
                Se um botão não responder, espere o prazo acabar: o teste anota
                a falha e segue.
              </p>
            </div>
            <div>
              <Button variant="outline" size="lg" onClick={() => run("start")}>
                Começar pelo mouse
              </Button>
            </div>
          </>
        ) : (
          <ConnectionNotice />
        )}
      </section>
      <div className="relative min-h-72 paper-grid">
        <ControllerDrawing view="live" />
      </div>
    </main>
  );
};

const GuidedTest = () => {
  useTestFeed();
  const stage = useTestStore((state) => state.stage);
  const action = useTestStore((state) => state.armed?.action);
  const report = useTestStore((state) => state.report);
  // Só os campos que mudam por passo: o prazo e o progresso vão por ref.
  const index = useTestStore((state) => state.session?.index);
  const { session } = useTestStore.getState();

  if (stage === "idle" || action === "start") {
    return <Idle />;
  }
  if ((stage === "done" || action === "retest") && report) {
    return <Finished key={report.id} report={report} />;
  }
  if (!session || index === undefined || index >= session.steps.length) {
    return null;
  }
  return <Running session={session} />;
};

export const Route = createFileRoute("/test")({
  head: () => ({ meta: [{ title: "Teste guiado · Manual de serviço" }] }),
  component: GuidedTest,
});
