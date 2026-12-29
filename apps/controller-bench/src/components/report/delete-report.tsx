import { Button } from "@lab/ui/components/button";
import { Effect } from "effect";
import { Trash2Icon } from "lucide-react";
import { useState } from "react";

import type { Report } from "@/diagnosis/contract";
import { formatDateTime } from "@/diagnosis/format";
import { m } from "@/paraglide/messages.js";
import { problemText } from "@/reports/problem";
import type { ReportProblem } from "@/reports/problem";
import { reportStore } from "@/reports/storage";

const triggerId = ({ id }: Report) => `delete-${id}`;

export const DeleteButton = ({
  report,
  open,
  onClick,
  compact = false,
}: {
  report: Report;
  open: boolean;
  onClick: () => void;
  /** Only the symbol, for a table row. */
  compact?: boolean;
}) => (
  <Button
    id={triggerId(report)}
    variant="outline"
    size={compact ? "icon-lg" : "lg"}
    aria-expanded={open}
    aria-label={m.reports_delete_named({
      date: formatDateTime(report.createdAt),
    })}
    onClick={onClick}
  >
    <Trash2Icon data-icon={compact ? undefined : "inline-start"} />
    {compact ? null : m.reports_delete()}
  </Button>
);

/** Asks on the page before erasing anything. */
export const DeletePrompt = ({
  report,
  onClose,
  onDeleted,
}: {
  report: Report;
  onClose: () => void;
  onDeleted: () => void;
}) => {
  const [problem, setProblem] = useState<ReportProblem | null>(null);
  const question = m.reports_delete_question({
    date: formatDateTime(report.createdAt),
  });

  const cancel = () => {
    onClose();
    document.querySelector<HTMLElement>(`#${triggerId(report)}`)?.focus();
  };
  /** The focus is always on one of the two buttons. */
  const cancelOnEscape = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      cancel();
    }
  };
  const confirm = async () => {
    const failure = await Effect.runPromise(
      Effect.match(reportStore().remove(report.id), {
        onFailure: ({ reason }) => reason,
        onSuccess: () => null,
      })
    );
    if (failure) {
      setProblem(failure);
    } else {
      onDeleted();
    }
  };

  return (
    <div
      role="alertdialog"
      aria-label={question}
      className="flex flex-wrap items-center gap-3 text-base whitespace-normal"
    >
      <div>
        <p className="font-semibold">{question}</p>
        {problem ? (
          <p role="alert" className="text-fault">
            {m.reports_delete_failed({ reason: problemText(problem) })}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          autoFocus
          variant="outline"
          size="lg"
          onClick={cancel}
          onKeyDown={cancelOnEscape}
        >
          {m.reports_delete_cancel()}
        </Button>
        <Button
          variant="destructive"
          size="lg"
          onClick={confirm}
          onKeyDown={cancelOnEscape}
        >
          {m.reports_delete_confirm()}
        </Button>
      </div>
    </div>
  );
};
