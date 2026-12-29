import type { SimulatedFault } from "@lab/controller/sources/faults";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { Closing } from "@/components/landing/closing";
import { CompatibilitySection } from "@/components/landing/compatibility-section";
import { FaultSection } from "@/components/landing/fault-section";
import { Hero } from "@/components/landing/hero";
import { RepairSection } from "@/components/landing/repair-section";
import { RestSection } from "@/components/landing/rest-section";
import { Stage } from "@/components/landing/stage";
import {
  manual,
  useLandingSource,
} from "@/components/landing/use-landing-source";
import type { Report } from "@/diagnosis/contract";
import { suspectParts } from "@/diagnosis/describe";
import { pageHead } from "@/lib/page-head";
import { m } from "@/paraglide/messages.js";

type Plate = "hero" | "rest" | "fault";

/** The section crossing the middle of the window decides the drawing's role. */
const useCurrentPlate = (
  plates: Record<Plate, RefObject<HTMLElement | null>>
): Plate => {
  const [current, setCurrent] = useState<Plate>("hero");
  const { fault, hero, rest } = plates;
  useEffect(() => {
    const names = new Map<Element, Plate>();
    for (const [name, ref] of Object.entries({ fault, hero, rest })) {
      if (ref.current) {
        names.set(ref.current, name as Plate);
      }
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting);
        const name = entered && names.get(entered.target);
        if (name) {
          setCurrent(name);
        }
      },
      // Below the drawing on phones, the middle of the window on computers.
      { rootMargin: "-55% 0px -44% 0px" }
    );
    for (const element of names.keys()) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [fault, hero, rest]);
  return current;
};

const Landing = () => {
  const { isReal } = useLandingSource();
  const hero = useRef<HTMLElement>(null);
  const rest = useRef<HTMLElement>(null);
  const fault = useRef<HTMLElement>(null);
  const plate = useCurrentPlate({ fault, hero, rest });
  const [picked, setPicked] = useState<SimulatedFault>("none");
  const [report, setReport] = useState<Report | null>(null);

  // The drawing has the fault its section talks about.
  useEffect(() => {
    const faults = {
      fault: picked,
      hero: "none",
      rest: "stick-drift",
    } as const;
    manual.setFault(faults[plate]);
  }, [picked, plate]);

  return (
    <main className="flex flex-1 flex-col">
      <div className="lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <Hero ref={hero} isReal={isReal} className="lg:col-start-1" />
        {/* On phones the drawing sticks across the three plates below the title. */}
        <div className="contents lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:block lg:border-l-2 lg:border-rule">
          <Stage
            manual={manual}
            isReal={isReal}
            focus={plate === "rest" ? "stick-left" : null}
            suspects={plate === "fault" && report ? suspectParts(report) : []}
            className="sticky top-0 z-10 h-[40svh] lg:h-svh"
          />
        </div>
        <RestSection
          ref={rest}
          manual={manual}
          isReal={isReal}
          className="lg:col-start-1 lg:border-t-2 lg:border-rule"
        />
        <FaultSection
          ref={fault}
          onDiagnosed={setReport}
          onPick={setPicked}
          className="border-t-2 border-rule lg:col-start-1"
        />
      </div>
      <RepairSection />
      <CompatibilitySection />
      <Closing />
    </main>
  );
};

export const Route = createFileRoute("/")({
  component: Landing,
  head: () =>
    pageHead({
      description: m.landing_meta_description(),
      path: "/",
      title: m.landing_meta_title(),
    }),
});
