import { useSourceStore } from "@lab/controller/browser-manager";
import { simulatedInfo } from "@lab/controller/sources/simulated-models";
import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { buttonVariants } from "@lab/ui/components/button";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useState } from "react";

import { ControllerPicker } from "@/components/controller-picker";
import { isCalibrated } from "@/diagnosis/steps";
import { useHydrated } from "@/hooks/use-hydrated";
import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";

type Choice = SimulatedModel | "other";

/** Sony's controllers are the only ones this page reads through WebHID. */
const isSony = (choice: Choice) =>
  choice === "dualshock4" || choice === "dualsense";

const triggers = (choice: Choice) => {
  if (choice === "other") {
    return m.landing_can_depends();
  }
  return simulatedInfo(choice).capabilities.analogTriggers
    ? m.landing_can_travel()
    : m.landing_can_switch();
};

const rowsFor = (choice: Choice): [string, string][] => [
  [
    m.landing_can_row_live(),
    choice === "other" ? m.landing_can_live_other() : m.landing_can_yes(),
  ],
  [m.landing_can_row_triggers(), triggers(choice)],
  [m.landing_can_row_drift(), m.landing_can_yes()],
  [
    m.landing_can_row_report(),
    choice !== "other" && isCalibrated(choice)
      ? m.landing_can_causes()
      : m.landing_can_measured(),
  ],
  [
    m.landing_can_row_vibration(),
    isSony(choice) || choice === "xbox-one"
      ? m.landing_can_some()
      : m.landing_can_system(),
  ],
  [
    m.landing_can_row_extra(),
    isSony(choice) ? m.landing_can_full() : m.landing_can_not_read(),
  ],
];

/** What this controller and this browser can measure together, and the way in. */
export const CompatibilitySection = ({
  suggested,
}: {
  /** The controller on the drawing. Looking up another one is still possible. */
  suggested: Choice;
}) => {
  const [looked, setLooked] = useState({ choice: suggested, suggested });
  const choice = looked.suggested === suggested ? looked.choice : suggested;
  const hydrated = useHydrated();
  const canUseWebHid = useSourceStore((state) => state.canUseWebHid);
  return (
    <LandingSection
      id="compatibility"
      figure="6"
      caption={m.landing_can_caption()}
      title={m.landing_can_title()}
      text={m.landing_can_text()}
    >
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:gap-10">
        <div className="border-2 border-rule bg-card">
          <ControllerPicker
            name="compatibility-model"
            legend={m.landing_can_pick()}
            value={choice}
            onPick={(next) => setLooked({ choice: next, suggested })}
            extra={{ id: "other", label: m.landing_can_other() }}
            labels
            className="grid-cols-3 border-b-2 border-rule sm:grid-cols-6 max-sm:[&>label]:border-b max-sm:[&>label:nth-of-type(3n)]:border-r-0 max-sm:[&>label:nth-of-type(n+4)]:border-b-0"
          />
          <dl aria-live="polite" className="text-base">
            {rowsFor(choice).map(([name, value]) => (
              <div
                key={name}
                className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] gap-3 border-rule px-3 py-2.5 leading-snug not-last:border-b sm:px-5"
              >
                <dt className="font-semibold">{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="flex flex-col gap-6">
          <div className="flex max-w-prose flex-col gap-2 text-base leading-relaxed">
            {hydrated && isSony(choice) ? (
              <p className="font-semibold">
                {canUseWebHid
                  ? m.landing_can_here_full()
                  : m.landing_can_here_basic()}
              </p>
            ) : null}
            {choice === "xbox-one" ? <p>{m.landing_can_series()}</p> : null}
            <p>{m.landing_can_beta()}</p>
          </div>
          <div className="flex flex-col items-start gap-3">
            <Link
              to="/test"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-14 px-6 text-lg font-semibold"
              )}
            >
              {m.landing_cta_mine()}
            </Link>
            <p className="max-w-prose text-base">{m.landing_end_text()}</p>
          </div>
        </div>
      </div>
    </LandingSection>
  );
};
