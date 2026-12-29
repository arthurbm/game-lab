import { ToneMark } from "@lab/ui/components/manual/stamp"
import type { StampTone } from "@lab/ui/components/manual/stamp"
import type { Report } from "@/diagnosis/contract"

const SEVERITY = {
  ok: { tone: "ok", label: "Bom" },
  attention: { tone: "attention", label: "Atenção" },
  fault: { tone: "fault", label: "Defeito" },
} as const satisfies Record<string, { tone: StampTone; label: string }>

/** Parecer: o que foi encontrado e o que fazer. O título fica com a página. */
export function OpinionBody({ opinion }: { opinion: Report["opinion"] }) {
  return (
    <div className="grid gap-6 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] print:grid-cols-[1.3fr_1fr] print:gap-4">
      <section>
        <h2 className="type-plate text-lg">O que foi encontrado</h2>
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
                <span className="sr-only">{SEVERITY[severity].label}: </span>
                {text}
              </p>
            </li>
          ))}
        </ul>
      </section>
      {opinion.nextSteps.length > 0 ? (
        <section>
          <h2 className="type-plate text-lg">O que fazer agora</h2>
          <ol className="mt-2 flex flex-col gap-3 border-t border-rule pt-2.5 text-base leading-snug print:gap-1.5 print:text-xs">
            {opinion.nextSteps.map((text, i) => (
              <li key={text} className="grid grid-cols-[1.75rem_minmax(0,1fr)]">
                <span className="type-poster text-xl">{i + 1}</span>
                {text}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}
