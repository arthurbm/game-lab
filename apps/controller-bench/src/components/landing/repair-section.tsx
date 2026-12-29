import { ComparisonTable } from "@/components/report/comparison-table";
import { RestOverlay } from "@/components/report/rest-overlay";
import { m } from "@/paraglide/messages.js";
import { compareReports } from "@/reports/compare";

import { LandingSection } from "./landing-section";
import { AFTER, BEFORE } from "./sample-reports";

/** Only the change matters: the same table and plot as the comparison page. */
export const RepairSection = () => (
  <LandingSection
    id="repair"
    figure="4"
    caption={m.landing_repair_caption()}
    title={m.landing_repair_title()}
    className="border-t-2 border-rule"
  >
    <p className="max-w-prose text-lg leading-relaxed">
      {m.landing_repair_text()}
    </p>
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <RestOverlay before={BEFORE} after={AFTER} stick="left" figure="4.1" />
      <div className="flex min-w-0 flex-col gap-3">
        <ComparisonTable
          changes={compareReports(BEFORE, AFTER).changes}
          model="dualshock4"
        />
        <p className="text-sm text-muted-foreground">
          {m.landing_repair_example()}
        </p>
      </div>
    </div>
  </LandingSection>
);
