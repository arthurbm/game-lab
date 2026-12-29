import { InlineStamp } from "@lab/ui/components/manual/stamp";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table";

import { VERDICT_LABELS } from "@/diagnosis/contract";
import type { Report } from "@/diagnosis/contract";
import { measurement } from "@/diagnosis/measurement";
import { reportSteps, stepPosition } from "@/diagnosis/steps";
import { VERDICT_TONES, stepKey, stepName, stepVerdict } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

/** The verdict of every input the controller has. */
export const ResultsTable = ({ report }: { report: Report }) => {
  const { controller, results } = report;
  return (
    <Table className="text-sm print:text-[11px]">
      <TableHeader>
        <TableRow className="border-rule bg-secondary hover:bg-secondary">
          <TableHead className="h-8 w-10 text-right">
            {m.reports_column_number()}
          </TableHead>
          <TableHead className="h-8">{m.reports_column_input()}</TableHead>
          <TableHead className="h-8 max-sm:hidden">
            {m.reports_column_measurement()}
          </TableHead>
          <TableHead className="h-8">{m.reports_column_verdict()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {reportSteps(controller).map((step) => {
          const verdict = stepVerdict(step, results);
          return (
            <TableRow key={stepKey(step)} className="print:break-inside-avoid">
              <TableCell className="py-1.5 text-right align-top type-reading text-xs leading-5 print:py-0.5">
                {stepPosition(step)}
              </TableCell>
              <TableCell className="py-1.5 align-top font-semibold whitespace-normal print:py-0.5">
                {stepName(step, controller.model)}
                <span className="block text-xs font-normal text-muted-foreground sm:hidden print:hidden">
                  {measurement(step, results)}
                </span>
              </TableCell>
              <TableCell className="py-1.5 align-top whitespace-normal max-sm:hidden print:py-0.5">
                {measurement(step, results)}
              </TableCell>
              <TableCell className="py-1.5 align-top print:py-0.5">
                <InlineStamp tone={VERDICT_TONES[verdict]}>
                  {VERDICT_LABELS[verdict]}
                </InlineStamp>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};
