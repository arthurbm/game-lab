import { ToneMark } from "@lab/ui/components/manual/stamp";
import type { StampTone } from "@lab/ui/components/manual/stamp";

import type { Description, Severity } from "@/diagnosis/describe";
import { m } from "@/paraglide/messages.js";

const SEVERITY: Record<Severity, { tone: StampTone; label: () => string }> = {
  attention: { label: () => m.reports_severity_attention(), tone: "attention" },
  fault: { label: () => m.reports_severity_fault(), tone: "fault" },
  info: { label: () => m.reports_severity_info(), tone: "untested" },
  ok: { label: () => m.reports_severity_ok(), tone: "ok" },
};

/** The opinion: measurements, probable causes, next steps. The page has the headline. */
export const OpinionBody = ({ opinion }: { opinion: Description }) => (
  <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] print:grid-cols-[1.3fr_1fr] print:gap-4">
    <section>
      <h2 className="type-plate text-lg">{m.reports_measured_title()}</h2>
      {opinion.note ? (
        <p className="mt-1 max-w-prose text-base print:text-xs">
          {opinion.note}
        </p>
      ) : null}
      <ul className="mt-2 divide-y divide-border border-y border-rule">
        {opinion.findings.map(({ severity, text }) => (
          <li
            key={text}
            className="flex gap-3 py-2.5 text-base leading-snug print:py-1 print:text-xs"
          >
            <ToneMark
              tone={SEVERITY[severity].tone}
              className="mt-0.5 size-5"
            />
            <p>
              <span className="sr-only">{SEVERITY[severity].label()}: </span>
              {text}
            </p>
          </li>
        ))}
      </ul>
    </section>
    <div className="flex flex-col gap-6 print:gap-3">
      {opinion.causes.length > 0 ? (
        <section>
          <h2 className="type-plate text-lg">{m.reports_causes_title()}</h2>
          <ul className="mt-2 flex flex-col gap-3 border-t border-rule pt-2.5 text-base leading-snug print:gap-1.5 print:text-xs">
            {opinion.causes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </section>
      ) : null}
      <section>
        <h2 className="type-plate text-lg">{m.reports_next_title()}</h2>
        <ol className="mt-2 flex flex-col gap-3 border-t border-rule pt-2.5 text-base leading-snug print:gap-1.5 print:text-xs">
          {opinion.nextSteps.map((text, i) => (
            <li key={text} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
              <span className="type-poster text-xl">{i + 1}</span>
              {text}
            </li>
          ))}
        </ol>
      </section>
    </div>
  </div>
);
