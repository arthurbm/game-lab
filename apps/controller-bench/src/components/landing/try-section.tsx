import type { Ref } from "react";

import { m } from "@/paraglide/messages.js";

import { LandingSection } from "./landing-section";

/**
 * Feel the fault, then read what the report says about it. On phones the drawing
 * comes along, pinned at the top of `slot` while these two blocks go by.
 */
export const TrySection = ({
  slot,
  still,
  rest,
  fault,
  className,
}: {
  slot: Ref<HTMLDivElement>;
  still: React.ReactNode;
  rest: React.ReactNode;
  fault: React.ReactNode;
  className?: string;
}) => (
  <LandingSection
    id="try"
    figure="3"
    caption={m.landing_rest_plate()}
    plate="rest"
    title={m.landing_rest_title()}
    text={m.landing_rest_text()}
    className={className}
  >
    <div
      ref={slot}
      data-plate="rest"
      className="sticky top-0 z-10 -mx-4 h-[24svh] min-h-44 border-y-2 border-rule bg-background sm:-mx-8 lg:hidden"
    >
      {/* Stands in while the drawing is on its way here. */}
      {still}
    </div>
    <div data-plate="rest">{rest}</div>
    <div
      data-plate="fault"
      className="scroll-mt-[26svh] lg:scroll-mt-8 lg:pt-8"
    >
      {fault}
    </div>
  </LandingSection>
);
