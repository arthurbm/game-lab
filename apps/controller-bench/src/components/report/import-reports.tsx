import { Button } from "@lab/ui/components/button";
import { ToneMark } from "@lab/ui/components/manual/stamp";
import { cn } from "cn";
import { Effect } from "effect";
import { UploadIcon } from "lucide-react";
import { useRef, useState } from "react";

import { m } from "@/paraglide/messages.js";
import { importFiles } from "@/reports/files";
import type { FileOutcome } from "@/reports/files";
import { problemText } from "@/reports/problem";
import { reportStore } from "@/reports/storage";

/** One line per thing that happened to a file. */
const outcomeLines = (outcome: FileOutcome): string[] => {
  if ("problem" in outcome) {
    return [problemText(outcome.problem)];
  }
  const { added, known, rejected } = outcome.summary;
  const lines = [...new Set(rejected)].map((reason) =>
    m.reports_import_rejected({
      count: rejected.filter((other) => other === reason).length,
      reason: problemText(reason),
    })
  );
  if (added > 0) {
    lines.unshift(m.reports_import_added({ count: added }));
  }
  if (known > 0) {
    lines.push(m.reports_import_known({ count: known }));
  }
  return lines.length > 0 ? lines : [m.reports_import_empty()];
};

const failed = (outcome: FileOutcome) =>
  "problem" in outcome || outcome.summary.rejected.length > 0;

/** File picker and drop area. The children go beside the import button. */
export const ImportReports = ({ children }: { children?: React.ReactNode }) => {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcomes, setOutcomes] = useState<FileOutcome[]>([]);

  const load = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }
    setBusy(true);
    setOutcomes(await Effect.runPromise(importFiles(reportStore(), files)));
    setBusy(false);
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- a drop area is mouse only, and the button inside does the same by keyboard
    <section
      aria-label={m.reports_import()}
      className={cn(
        "flex flex-col gap-3 border-2 border-dashed border-rule bg-background p-4",
        over && "bg-accent"
      )}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        // Moving over a child also fires this.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setOver(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        void load([...event.dataTransfer.files]);
      }}
    >
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          multiple
          aria-label={m.reports_import()}
          className="hidden"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            // Lets the same file be chosen again after a fix.
            event.target.value = "";
            void load(files);
          }}
        />
        <Button
          variant="outline"
          size="lg"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <UploadIcon data-icon="inline-start" />
          {m.reports_import()}
        </Button>
        {children}
        <p className="text-sm max-sm:hidden">
          {over ? m.reports_import_drop() : m.reports_import_hint()}
        </p>
      </div>
      <p className="max-w-prose text-base">{m.reports_storage_note()}</p>
      <div aria-live="polite">
        {busy ? <p>{m.reports_import_busy()}</p> : null}
        {!busy && outcomes.length > 0 ? (
          <div className="flex flex-col items-start gap-2 border-t border-rule pt-3">
            <h2 className="type-plate text-base">
              {m.reports_import_results()}
            </h2>
            <ul className="flex flex-col gap-2 text-base">
              {outcomes.map((outcome, i) => (
                // Two files can share a name, and the list never reorders.
                <li key={`${i}-${outcome.file}`} className="flex gap-2">
                  <ToneMark
                    tone={failed(outcome) ? "attention" : "ok"}
                    className="mt-1"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">
                      {outcome.file}
                    </p>
                    {outcomeLines(outcome).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
            <Button variant="outline" onClick={() => setOutcomes([])}>
              {m.reports_import_dismiss()}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
};
