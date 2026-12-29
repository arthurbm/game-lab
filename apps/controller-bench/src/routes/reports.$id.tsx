import { Button, buttonVariants } from "@lab/ui/components/button";
import { Stamp } from "@lab/ui/components/manual/stamp";
import { TitleCell } from "@lab/ui/components/manual/title-block";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@lab/ui/components/select";
import {
  Link,
  createFileRoute,
  notFound,
  useNavigate,
} from "@tanstack/react-router";
import { cn } from "cn";
import { PrinterIcon } from "lucide-react";
import { useEffect } from "react";

import { ControllerTitleBlock } from "@/components/controller-title-block";
import { OpinionBody } from "@/components/report/opinion";
import { ResultsTable } from "@/components/report/results-table";
import { VerdictFigure } from "@/components/report/verdict-figure";
import { formatDate, plural } from "@/lib/format";
import { CHECKLIST, overallStamp, stepVerdict } from "@/lib/parts";
import { getReport, listReports } from "@/reports/functions";
import { useUiStore } from "@/stores/ui";

const ReportNotFound = () => (
  <main className="flex flex-1 flex-col items-start justify-center gap-5 paper-grid p-4 sm:p-10">
    <h1 className="type-poster text-6xl text-balance sm:text-8xl">
      Este laudo não existe
    </h1>
    <p className="max-w-prose text-lg">
      O endereço pode estar incompleto, ou o arquivo foi apagado da pasta
      laudos.
    </p>
    <Link to="/reports" className={cn(buttonVariants({ size: "lg" }))}>
      Ver todos os laudos
    </Link>
  </main>
);

/** Impressão sempre em papel, mesmo com a página em cianótipo. */
const usePaperOnPrint = () => {
  useEffect(() => {
    let previous = useUiStore.getState().theme;
    const before = () => {
      previous = useUiStore.getState().theme;
      useUiStore.getState().setTheme("light", { persist: false });
    };
    const after = () =>
      useUiStore.getState().setTheme(previous, { persist: false });
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
};

/** Troca para papel antes, para a cena redesenhar nas cores da impressão. */
const print = () => {
  const { theme, setTheme } = useUiStore.getState();
  setTheme("light", { persist: false });
  const deadline = performance.now() + 4000;
  const wait = () => {
    const ready = document.querySelector("[data-print-ready=light]");
    if (!ready && performance.now() < deadline) {
      setTimeout(wait, 100);
      return;
    }
    window.print();
    setTheme(theme, { persist: false });
  };
  wait();
};

const NONE = "nenhum";

const ReportSheet = () => {
  const { report, earlier } = Route.useLoaderData();
  const { comparar } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  usePaperOnPrint();

  const other = earlier.find(({ id }) => id === comparar);
  const { results, opinion, controller } = report;
  const overall = overallStamp(results);
  const changes = other
    ? CHECKLIST.filter(
        (step) =>
          stepVerdict(step, results) !== stepVerdict(step, other.results)
      ).length
    : 0;
  const options = [
    { value: NONE, label: "Sem comparação" },
    ...earlier.map(({ id, createdAt }) => ({
      value: id,
      label: formatDate(createdAt),
    })),
  ];

  return (
    <main className="flex flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-rule px-4 py-3 sm:px-8 print:hidden">
        <Link
          to="/reports"
          className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
        >
          Todos os laudos
        </Link>
        {earlier.length > 0 ? (
          <div className="flex items-center gap-2">
            <span id="compare-label" className="text-sm">
              Comparar com
            </span>
            <Select
              items={options}
              value={other?.id ?? NONE}
              onValueChange={(value) =>
                void navigate({
                  search: value === NONE || !value ? {} : { comparar: value },
                  replace: true,
                  resetScroll: false,
                })
              }
            >
              <SelectTrigger
                aria-labelledby="compare-label"
                className="min-w-40 data-[size=default]:h-9"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <Button size="lg" className="sm:ml-auto" onClick={print}>
          <PrinterIcon data-icon="inline-start" />
          Imprimir
        </Button>
      </div>

      <article className="flex flex-col gap-8 p-4 sm:p-8 print:gap-5 print:p-0">
        <header className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] print:grid-cols-2">
          <div className="flex flex-col items-start justify-between gap-6">
            <h1 className="type-poster text-[clamp(2.5rem,5.6vw,5.5rem)] text-balance print:text-4xl">
              {opinion.headline}
            </h1>
            <Stamp
              size="lg"
              tone={overall.tone}
              detail={formatDate(report.createdAt)}
              className="m-2"
            >
              {overall.label}
            </Stamp>
            <ControllerTitleBlock info={controller} className="w-full max-w-lg">
              <TitleCell label="Laudo" className="col-span-2">
                <span className="type-reading">{report.id}</span>
              </TitleCell>
            </ControllerTitleBlock>
          </div>
          <VerdictFigure results={results} />
        </header>

        <OpinionBody opinion={opinion} />

        <section className="min-w-0 print:break-inside-avoid">
          <h2 className="type-plate text-lg">Relação de entradas</h2>
          {other ? (
            <p className="mt-1 text-base">
              {changes === 0
                ? `Nada mudou desde ${formatDate(other.createdAt)}.`
                : `${plural(changes, "entrada mudou", "entradas mudaram")} desde ${formatDate(other.createdAt)}.`}
            </p>
          ) : null}
          <div className="mt-2 border-2 border-rule bg-card">
            <ResultsTable results={results} earlier={other?.results} />
          </div>
        </section>
      </article>
    </main>
  );
};

export const Route = createFileRoute("/reports/$id")({
  validateSearch: (search): { comparar?: string } =>
    typeof search.comparar === "string" ? { comparar: search.comparar } : {},
  loader: async ({ params }) => {
    // Id fora do formato também é "não existe" para quem lê a página.
    const report = await getReport({ data: params.id }).catch(() => null);
    if (!report) {
      throw notFound();
    }
    const all = await listReports();
    return {
      report,
      earlier: all.filter((other) => other.createdAt < report.createdAt),
    };
  },
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `Laudo de ${formatDate(loaderData.report.createdAt)} · Manual de serviço`
          : "Laudo não encontrado · Manual de serviço",
      },
    ],
  }),
  notFoundComponent: ReportNotFound,
  component: ReportSheet,
});
