import { Link, createFileRoute } from "@tanstack/react-router"

import { ToneMark } from "@/components/manual/stamp"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { buttonVariants } from "@/components/ui/button"
import { VERDICT_LABELS } from "@/diagnosis/contract"
import type { Laudo, Verdict } from "@/diagnosis/contract"
import { listLaudos } from "@/laudos/functions"
import { formatDate } from "@/lib/format"
import { VERDICT_TONES, countVerdicts } from "@/lib/parts"
import { cn } from "@/lib/utils"

export const Route = createFileRoute("/laudos/")({
  head: () => ({ meta: [{ title: "Laudos · Manual de serviço" }] }),
  loader: () => listLaudos(),
  component: LaudoList,
})

function Counts({ laudo }: { laudo: Laudo }) {
  const counts = countVerdicts(laudo.results)
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1">
      {(Object.entries(counts) as Array<[Verdict, number]>)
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
  )
}

function LaudoList() {
  const laudos = Route.useLoaderData()
  if (laudos.length === 0)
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
            <Link to="/teste" className={cn(buttonVariants({ size: "lg" }))}>
              Fazer o teste guiado
            </Link>
          </EmptyContent>
        </Empty>
      </main>
    )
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
            {laudos.map((laudo, i) => (
              <TableRow key={laudo.id} className="relative">
                <TableCell className="text-right align-top">
                  <span className="type-poster text-2xl">
                    {laudos.length - i}
                  </span>
                </TableCell>
                <TableCell className="align-top whitespace-normal">
                  <Link
                    to="/laudos/$id"
                    params={{ id: laudo.id }}
                    className="font-semibold whitespace-nowrap underline decoration-signal decoration-2 underline-offset-4 after:absolute after:inset-0 focus-visible:outline-3 focus-visible:outline-ring"
                  >
                    {formatDate(laudo.createdAt)}
                  </Link>
                  <p className="mt-1 md:hidden">{laudo.opinion.headline}</p>
                  <div className="mt-2 sm:hidden">
                    <Counts laudo={laudo} />
                  </div>
                </TableCell>
                <TableCell className="align-top whitespace-normal max-md:hidden">
                  {laudo.opinion.headline}
                </TableCell>
                <TableCell className="align-top max-sm:hidden">
                  <Counts laudo={laudo} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </main>
  )
}
