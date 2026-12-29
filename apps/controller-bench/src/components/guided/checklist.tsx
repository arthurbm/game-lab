import { ToneMark } from "@lab/ui/components/manual/stamp"
import type { StampTone } from "@lab/ui/components/manual/stamp"
import { VERDICT_LABELS } from "@/diagnosis/contract"
import type { Session } from "@/diagnosis/contract"
import { VERDICT_TONES, stepKey, stepName, stepVerdict } from "@/lib/parts"
import { cn } from "cn"

/** Folha de verificação: o que já passou, o atual e o que falta. */
export function Checklist({ session }: { session: Session }) {
  return (
    <ol
      aria-label="Folha de verificação"
      className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] overflow-hidden border-t border-rule max-sm:hidden"
    >
      {session.steps.map((step, i) => {
        const done = i < session.index
        const current = i === session.index
        const verdict = done ? stepVerdict(step, session.results) : null
        const tone: StampTone | null = verdict && VERDICT_TONES[verdict]
        return (
          <li
            key={stepKey(step)}
            aria-current={current ? "step" : undefined}
            className={cn(
              "-mr-px -mb-px flex min-h-9 items-center gap-1.5 border-r border-b px-2 py-1 text-xs leading-tight",
              current && "bg-signal font-semibold text-signal-foreground",
              !done && !current && "text-muted-foreground"
            )}
          >
            <span className="flex size-4 shrink-0 items-center justify-center">
              {tone ? <ToneMark tone={tone} /> : null}
            </span>
            <span className="min-w-0">{stepName(step)}</span>
            {verdict ? (
              <span className="sr-only">: {VERDICT_LABELS[verdict]}</span>
            ) : null}
          </li>
        )
      })}
    </ol>
  )
}
