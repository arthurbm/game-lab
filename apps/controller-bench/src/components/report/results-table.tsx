import { ArrowRightIcon } from "lucide-react"

import { formatAxis } from "@lab/ui/components/manual/stick-plot"
import { InlineStamp } from "@lab/ui/components/manual/stamp"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table"
import { VERDICT_LABELS } from "@/diagnosis/contract"
import type { Results, Step } from "@/diagnosis/contract"
import { percent, plural } from "@/lib/format"
import {
  CHECKLIST,
  VERDICT_TONES,
  stepKey,
  stepName,
  stepVerdict,
} from "@/lib/parts"
import { cn } from "cn"

/** O que foi medido, em uma linha, com os números que sustentam o veredito. */
function measurement(step: Step, results: Results): string {
  if (stepVerdict(step, results) === "untested") return "Sem medida"
  switch (step.kind) {
    case "rest":
      return ""
    case "button": {
      const { asked, answered, bounces, stuck } = results.buttons[step.button]
      return [
        `${answered} de ${asked} pedidos`,
        bounces > 0 && plural(bounces, "repique", "repiques"),
        stuck && "preso em repouso",
      ]
        .filter(Boolean)
        .join(", ")
    }
    case "trigger": {
      const { rest, max } = results.triggers[step.trigger]
      return `Solto ${percent(rest)}, fundo ${percent(max)}`
    }
    case "stick": {
      const { rest, range } = results.sticks[step.stick]
      const span = (from: number, to: number) =>
        `${formatAxis(from)}\u00a0a\u00a0${formatAxis(to)}`
      return `Centro ${formatAxis(rest.x)}\u00a0${formatAxis(rest.y)}, tremor ${percent(rest.noise)}, X\u00a0${span(range.minX, range.maxX)}, Y\u00a0${span(range.minY, range.maxY)}`
    }
    case "touchpad":
      return `${percent(results.touchpad.coverage)} da área`
  }
}

function VerdictMark({ step, results }: { step: Step; results: Results }) {
  const verdict = stepVerdict(step, results)
  return (
    <InlineStamp tone={VERDICT_TONES[verdict]}>
      {VERDICT_LABELS[verdict]}
    </InlineStamp>
  )
}

/** Veredito de cada entrada. Com `earlier`, mostra de onde cada uma veio. */
export function ResultsTable({
  results,
  earlier,
}: {
  results: Results
  earlier?: Results
}) {
  return (
    <Table className="text-sm print:text-[11px]">
      <TableHeader>
        <TableRow className="border-rule bg-secondary hover:bg-secondary">
          <TableHead className="h-8 w-10 text-right">Nº</TableHead>
          <TableHead className="h-8">Entrada</TableHead>
          <TableHead className="h-8 max-sm:hidden">Medida</TableHead>
          {earlier ? (
            <TableHead className="h-8 max-sm:hidden">Antes</TableHead>
          ) : null}
          <TableHead className="h-8">Veredito</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {CHECKLIST.map((step, i) => {
          const changed =
            earlier && stepVerdict(step, earlier) !== stepVerdict(step, results)
          return (
            <TableRow
              key={stepKey(step)}
              className={cn(
                "print:break-inside-avoid",
                changed && "bg-signal/15"
              )}
            >
              <TableCell className="py-1.5 text-right align-top type-reading text-xs leading-5 print:py-0.5">
                {i + 1}
              </TableCell>
              <TableCell className="py-1.5 align-top font-semibold whitespace-normal print:py-0.5">
                {stepName(step)}
                <span className="block text-xs font-normal text-muted-foreground sm:hidden">
                  {measurement(step, results)}
                </span>
              </TableCell>
              <TableCell className="py-1.5 align-top whitespace-normal max-sm:hidden print:py-0.5">
                {measurement(step, results)}
              </TableCell>
              {earlier ? (
                <TableCell className="py-1.5 align-top max-sm:hidden print:py-0.5">
                  {changed ? (
                    <span className="inline-flex items-center gap-2">
                      <VerdictMark step={step} results={earlier} />
                      <ArrowRightIcon aria-hidden className="size-4" />
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Igual</span>
                  )}
                </TableCell>
              ) : null}
              <TableCell className="py-1.5 align-top print:py-0.5">
                <VerdictMark step={step} results={results} />
                {changed ? (
                  <span className="mt-1 block text-xs sm:hidden">
                    Antes: {VERDICT_LABELS[stepVerdict(step, earlier)]}
                  </span>
                ) : null}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
