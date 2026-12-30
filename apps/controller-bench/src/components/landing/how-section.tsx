import type { SimulatedModel } from "@lab/controller/sources/simulated-models";
import { Stamp, ToneMark } from "@lab/ui/components/manual/stamp";
import { cn } from "cn";

import { ButtonGlyph, hasGlyph } from "@/components/button-glyph";
import { THUMB } from "@/components/controller-picker";
import { buttonName } from "@/lib/parts";
import { m } from "@/paraglide/messages.js";
import { ControllerStill } from "@/scene/controller-still";
import { sceneModel } from "@/scene/models";

import { LandingSection } from "./landing-section";

/** The identification block, as the test bench shows it. */
const Connected = ({ model }: { model: SimulatedModel }) => (
  <div className="flex w-full flex-col items-center gap-1">
    <ControllerStill
      model={model}
      className="h-14 w-full sm:h-20"
      style={THUMB}
    />
    <p className="flex items-center gap-1.5 text-xs font-semibold sm:text-sm">
      <span
        aria-hidden
        className="size-2.5 rounded-full border-2 border-rule bg-signal"
      />
      {sceneModel(model)?.name}
    </p>
  </div>
);

/** One request of the guided test, with two presses already answered. */
const Asking = ({ model }: { model: SimulatedModel }) => (
  <div className="flex flex-col items-center gap-2">
    <p className="flex items-center gap-2 text-sm font-semibold sm:text-base">
      {m.landing_how_request()}
      <span className="flex size-8 items-center justify-center rounded-full border-2 border-rule bg-background sm:size-10">
        {hasGlyph("cross", model) ? (
          <ButtonGlyph button="cross" model={model} className="size-5" />
        ) : (
          <span className="type-plate">{buttonName("cross", model)}</span>
        )}
      </span>
    </p>
    <div className="flex gap-1.5">
      {[true, true, false].map((answered, index) => (
        <span
          // The three requests never change places.
          // oxlint-disable-next-line react/no-array-index-key
          key={index}
          className={cn(
            "flex size-7 items-center justify-center border-2 border-rule sm:size-9",
            answered ? "bg-card" : "bg-signal"
          )}
        >
          {answered ? <ToneMark tone="ok" /> : null}
        </span>
      ))}
    </div>
  </div>
);

const Stamped = () => (
  <div className="flex w-full max-w-36 flex-col items-center gap-2">
    <div aria-hidden className="flex w-full flex-col gap-1.5">
      {["w-full", "w-4/5"].map((width) => (
        <span key={width} className={cn("h-1.5 bg-rule/25", width)} />
      ))}
    </div>
    <Stamp tone="ok" className="max-sm:scale-85">
      {m.diagnosis_verdict_approved()}
    </Stamp>
  </div>
);

/** Three steps, each shown by the thing itself. */
export const HowSection = ({
  model,
  className,
}: {
  model: SimulatedModel;
  className?: string;
}) => {
  const steps = [
    {
      figure: <Connected model={model} />,
      text: m.landing_how_connect_text(),
      title: m.landing_how_connect_title(),
    },
    {
      figure: <Asking model={model} />,
      text: m.landing_how_test_text(),
      title: m.landing_how_test_title(),
    },
    {
      figure: <Stamped />,
      text: m.landing_how_report_text(),
      title: m.landing_how_report_title(),
    },
  ];
  return (
    <LandingSection
      id="how"
      figure="2"
      caption={m.landing_how_caption()}
      title={m.landing_how_title()}
      text={m.landing_how_text()}
      className={className}
    >
      <ol className="border-2 border-rule bg-card @2xl:grid @2xl:grid-cols-3">
        {steps.map(({ figure, text, title }, index) => (
          <li
            key={title}
            className="grid grid-cols-[8.75rem_minmax(0,1fr)] items-stretch border-rule not-last:border-b-2 sm:grid-cols-[13rem_minmax(0,1fr)] @2xl:grid-cols-1 @2xl:not-last:border-r-2 @2xl:not-last:border-b-0"
          >
            <div className="flex min-h-26 items-center justify-center border-r border-rule paper-grid p-2.5 @2xl:min-h-40 @2xl:border-r-0 @2xl:border-b">
              {figure}
            </div>
            <div className="flex flex-col justify-center gap-0.5 p-3 sm:p-4 @2xl:justify-start">
              <h3 className="flex items-baseline gap-2 type-plate text-lg">
                <span className="type-poster text-xl">{index + 1}</span>
                {title}
              </h3>
              <p className="text-base leading-snug">{text}</p>
            </div>
          </li>
        ))}
      </ol>
    </LandingSection>
  );
};
