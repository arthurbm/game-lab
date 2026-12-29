import { buttonVariants } from "@lab/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@lab/ui/components/empty";
import { ToneMark } from "@lab/ui/components/manual/stamp";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table";
import { Link, createFileRoute } from "@tanstack/react-router";
import { cn } from "cn";

import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Report, Verdict } from "@/diagnosis/contract";
import { formatDate } from "@/lib/format";
import { VERDICT_TONES, countVerdicts } from "@/lib/parts";
import { listReports } from "@/reports/functions";

const Counts = ({ report }: { report: Report }) => {
  const counts = countVerdicts(report.results);
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {(Object.entries(counts) as [Verdict, number][])
        .filter(([, n]) => n > 0)
        .map(([verdict, n]) => (
          <li
            key={verdict}
            title={VERDICT_LABELS[verdict]}
            className="flex items-center gap-1"
          >
            <ToneMark tone={VERDICT_TONES[verdict]} />
            <span className="type-reading">{n}</span>
            <span className="sr-only">{VERDICT_LABELS[verdict]}</span>
          </li>
        ))}
    </ul>
  );
};

const ReportList = () => {
  const reports = Route.useLoaderData();
  if (reports.length === 0) {
    return (
      <main className="flex flex-1 paper-grid p-4">
        <Empty>
          <EmptyHeader className="max-w-lg">
            <EmptyTitle className="type-poster text-6xl font-extrabold sm:text-7xl">
              <h1>Nenhum laudo ainda</h1>
            </EmptyTitle>
            <EmptyDescription className="text-lg text-foreground">
              O teste guiado salva um laudo aqui assim que termina.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link to="/test" className={cn(buttonVariants({ size: "lg" }))}>
              Fazer o teste guiado
            </Link>
          </EmptyContent>
        </Empty>
      </main>
    );
  }
  return (
    <main className="flex flex-1 flex-col gap-6 p-4 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="type-poster text-6xl sm:text-8xl">Laudos</h1>
        <p className="max-w-sm text-base">
          Cada linha é um teste completo do controle, do mais novo para o mais
          antigo.
        </p>
      </div>
      <div className="border-2 border-rule bg-card">
        <Table className="text-base">
          <TableHeader>
            <TableRow className="border-rule bg-secondary hover:bg-secondary">
              <TableHead className="w-14 text-right">Rev.</TableHead>
              <TableHead>Data</TableHead>
              <TableHead className="max-md:hidden">Parecer</TableHead>
              <TableHead className="max-sm:hidden">Resultado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((report, i) => (
              <TableRow key={report.id} className="relative">
                <TableCell className="text-right align-top">
                  <span className="type-poster text-2xl">
                    {reports.length - i}
                  </span>
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  <Link
                    to="/reports/$id"
                    params={{ id: report.id }}
                    className="font-semibold whitespace-nowrap underline decoration-signal decoration-2 underline-offset-4 after:absolute after:inset-0 focus-visible:outline-3 focus-visible:outline-ring"
                  >
                    {formatDate(report.createdAt)}
                  </Link>
                  <p className="mt-1 md:hidden">{report.opinion.headline}</p>
                  <div className="mt-2 sm:hidden">
                    <Counts report={report} />
                  </div>
                </TableCell>
                <TableCell className="align-top whitespace-normal max-md:hidden">
                  {report.opinion.headline}
                </TableCell>
                <TableCell className="align-top max-sm:hidden">
                  <Counts report={report} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  );
};

export const Route = createFileRoute("/reports/")({
  head: () => ({ meta: [{ title: "Laudos · Manual de serviço" }] }),
  loader: () => listReports(),
  component: ReportList,
});
