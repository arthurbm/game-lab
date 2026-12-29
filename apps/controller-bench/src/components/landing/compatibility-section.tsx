import { useSourceStore } from "@lab/controller/browser-manager";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lab/ui/components/table";

import { useHydrated } from "@/hooks/use-hydrated";
import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";

const ROWS = [
  [m.landing_can_row_buttons, m.landing_can_yes, m.landing_can_yes],
  [m.landing_can_row_drift, m.landing_can_yes, m.landing_can_yes],
  [m.landing_can_row_report, m.landing_can_yes, m.landing_can_yes],
  [m.landing_can_row_vibration, m.landing_can_some, m.landing_can_sony],
  [m.landing_can_row_touchpad, m.landing_can_no, m.landing_can_sony],
] as const;

export const CompatibilitySection = () => {
  const hydrated = useHydrated();
  const canUseWebHid = useSourceStore((state) => state.canUseWebHid);
  return (
    <LandingSection
      id="compatibility"
      figure="5"
      caption={m.landing_can_input()}
      title={m.landing_can_title()}
      className="border-t-2 border-rule"
    >
      <p className="max-w-prose text-lg leading-relaxed">
        {m.landing_can_text()}
      </p>
      <div className="overflow-x-auto border-2 border-rule bg-card">
        <Table className="text-base">
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-normal">
                {m.landing_can_input()}
              </TableHead>
              <TableHead className="whitespace-normal">
                {m.landing_can_any()}
              </TableHead>
              <TableHead className="whitespace-normal">
                {m.landing_can_chromium()}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ROWS.map(([input, any, chromium]) => (
              <TableRow key={input()}>
                <TableHead scope="row" className="whitespace-normal">
                  {input()}
                </TableHead>
                <TableCell className="whitespace-normal">{any()}</TableCell>
                <TableCell className="whitespace-normal">
                  {chromium()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="grid max-w-5xl gap-4 text-base leading-relaxed md:grid-cols-2 md:gap-8">
        <p>{m.landing_can_controllers()}</p>
        <div className="flex flex-col gap-2">
          {hydrated ? (
            <p className="font-semibold">
              {canUseWebHid
                ? m.landing_can_here_full()
                : m.landing_can_here_basic()}
            </p>
          ) : null}
          <p>{m.landing_can_beta()}</p>
        </div>
      </div>
    </LandingSection>
  );
};
