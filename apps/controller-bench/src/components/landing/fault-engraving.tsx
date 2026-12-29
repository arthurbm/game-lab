import { useMemo } from "react";

import { Engraving } from "@/components/press/sheet";
import type { Report } from "@/diagnosis/contract";
import { overallVerdict } from "@/diagnosis/steps";
import { m } from "@/paraglide/messages.js";
import { plateOf } from "@/press/plate";

/** The same report as a print of the engraving press. Loaded on demand. */
const FaultEngraving = ({ report }: { report: Report }) => {
  const plate = useMemo(() => plateOf(report), [report]);
  return (
    <Engraving
      plate={plate}
      label={m.press_print_label({
        controller: report.controller.name,
        result: overallVerdict(report).label,
      })}
      text={{ date: "", serial: report.id }}
      className="block w-full drop-shadow-lg"
    />
  );
};

export default FaultEngraving;
