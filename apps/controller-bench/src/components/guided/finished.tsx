import { useControllerStore } from "@lab/controller/store";
import { Button, buttonVariants } from "@lab/ui/components/button";
import { Stamp } from "@lab/ui/components/manual/stamp";
import { TickRuler } from "@lab/ui/components/manual/tick-ruler";
import type { TickRulerHandle } from "@lab/ui/components/manual/tick-ruler";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useEffect, useRef } from "react";

import { ConnectionNotice } from "@/components/connection-notice";
import { OpinionBody } from "@/components/report/opinion";
import type { Report } from "@/diagnosis/contract";
import { plural } from "@/lib/format";
import { countVerdicts, failedSteps, overallStamp } from "@/lib/parts";
import { useTestStore } from "@/stores/test-session";

const SaveStatus = ({ report }: { report: Report }) => {
  const saving = useTestStore((state) => state.saving);
  const save = useTestStore((state) => state.save);
  return (
    <div role="status" className="flex flex-wrap items-center gap-3 text-base">
      {saving === "saved" ? (
        <>
          <p>Laudo salvo.</p>
          <Link
            to="/reports/$id"
            params={{ id: report.id }}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
          >
            Abrir o laudo completo
          </Link>
        </>
      ) : saving === "error" ? (
        <>
          <p className="font-semibold text-fault">
            O laudo não foi salvo. O parecer abaixo existe só nesta tela.
          </p>
          <Button size="lg" onClick={() => void save()}>
            Tentar salvar de novo
          </Button>
        </>
      ) : (
        <p>Salvando o laudo…</p>
      )}
    </div>
  );
};

/** Refazer pelo próprio controle: segurar qualquer botão. */
const Retest = ({ count }: { count: number }) => {
  const ruler = useRef<TickRulerHandle>(null);
  const run = useTestStore((state) => state.run);
  const connected = useControllerStore(
    (state) => state.connection.status === "connected"
  );
  useEffect(
    () =>
      useTestStore.subscribe(({ hold, stage }) =>
        ruler.current?.set(stage === "armed" ? 1 : (hold?.progress ?? 0))
      ),
    []
  );
  if (!connected) {
    return <ConnectionNotice />;
  }
  return (
    <section className="flex flex-col gap-3 border-2 border-rule bg-card p-4">
      <h2 className="type-plate text-lg text-balance sm:text-xl">
        Segure qualquer botão do controle para refazer{" "}
        {plural(count, "item que falhou", "itens que falharam")}
      </h2>
      <TickRuler ref={ruler} />
      <div>
        <Button variant="outline" size="lg" onClick={() => run("retest")}>
          Refazer pelo mouse
        </Button>
      </div>
    </section>
  );
};

export const Finished = ({ report }: { report: Report }) => {
  const reset = useTestStore((state) => state.reset);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const overall = overallStamp(report.results);
  const counts = countVerdicts(report.results);
  const failed = failedSteps(report.results).filter((s) => s.kind !== "rest");
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  return (
    <main className="flex flex-1 flex-col">
      {/* Tudo que se faz com o controle na mão cabe na primeira tela. */}
      <div className="grid border-b border-rule lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex flex-col items-start gap-6 p-4 sm:p-8">
          <h1
            ref={heading}
            tabIndex={-1}
            className="type-poster text-[clamp(2.5rem,5.4vw,5.5rem)] text-balance outline-none"
          >
            {report.opinion.headline}
          </h1>
          <Stamp
            hit
            size="lg"
            tone={overall.tone}
            detail={`${counts.approved} de ${total} aprovados`}
            className="m-2"
          >
            {overall.label}
          </Stamp>
        </div>
        <div className="flex flex-col justify-center gap-5 p-4 max-lg:pt-0 sm:p-8 lg:border-l lg:border-rule">
          {failed.length > 0 ? <Retest count={failed.length} /> : null}
          <SaveStatus report={report} />
          <div>
            <Button variant="outline" size="lg" onClick={reset}>
              Começar um teste novo
            </Button>
          </div>
        </div>
      </div>
      <div className="p-4 sm:p-8">
        <OpinionBody opinion={report.opinion} />
      </div>
    </main>
  );
};
