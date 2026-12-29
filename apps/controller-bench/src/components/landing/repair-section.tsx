import { InlineStamp } from "@lab/ui/components/manual/stamp";
import { cn } from "cn";
import { ArrowDownIcon } from "lucide-react";

import { RestOverlay } from "@/components/report/rest-overlay";
import type { Report } from "@/diagnosis/contract";
import { formatPercent } from "@/diagnosis/format";
import { centerOffset } from "@/diagnosis/results";
import { VERDICT_TONES, verdictName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";
import { AFTER, BEFORE } from "./sample-reports";

const Side = ({
  label,
  report,
  className,
}: {
  label: string;
  report: Report;
  className?: string;
}) => {
  const stick = report.results.sticks.left;
  return (
    <div className={cn("flex flex-col items-start gap-1.5 p-4", className)}>
      <p className="text-sm font-semibold sm:text-base">{label}</p>
      <p className="type-poster text-6xl sm:text-8xl">
        {formatPercent(centerOffset(stick))}
      </p>
      <InlineStamp tone={VERDICT_TONES[stick.verdict]}>
        {verdictName(stick.verdict)}
      </InlineStamp>
    </div>
  );
};

/** The change speaks for itself: two numbers and where the stick rested. */
export const RepairSection = () => (
  <LandingSection
    id="repair"
    figure="4"
    caption={m.landing_repair_caption()}
    title={m.landing_repair_title()}
    text={m.landing_repair_text()}
  >
    <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-8">
      <div className="flex flex-col border-2 border-rule bg-card">
        <p className="border-b border-rule px-4 py-2.5 text-sm font-semibold sm:text-base">
          {m.landing_repair_measure()}
        </p>
        <div className="relative grid flex-1 grid-cols-2 items-center">
          <Side
            label={m.landing_repair_before()}
            report={BEFORE}
            className="border-r border-rule"
          />
          <Side
            label={m.landing_repair_after()}
            report={AFTER}
            className="pl-9 sm:pl-12"
          />
          <span
            aria-hidden
            className="absolute top-1/2 left-1/2 flex size-10 -translate-1/2 items-center justify-center rounded-full border-2 border-rule bg-signal text-signal-foreground"
          >
            <ArrowDownIcon className="size-5 -rotate-90" />
          </span>
        </div>
        <p className="border-t border-rule px-4 py-2.5 text-sm text-muted-foreground">
          {m.landing_repair_example()}
        </p>
      </div>
      {/* On a phone the two numbers already tell it. */}
      <div className="max-sm:hidden">
        <RestOverlay before={BEFORE} after={AFTER} stick="left" figure="4.1" />
      </div>
    </div>
  </LandingSection>
);
