import type { SimulatedFault } from "@lab/controller/sources/faults";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { Closing } from "@/components/landing/closing";
import { CompatibilitySection } from "@/components/landing/compatibility-section";
import { FaultSection } from "@/components/landing/fault-section";
import { HeroOffer, HeroTitle } from "@/components/landing/hero";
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

const PLATES = ["hero", "rest", "fault"] as const;
type Plate = (typeof PLATES)[number];

/** The section crossing the middle of the window decides the drawing's role. */
const useCurrentPlate = (page: RefObject<HTMLElement | null>): Plate => {
  const [current, setCurrent] = useState<Plate>("hero");
  useEffect(() => {
    const crossing = new Set<Element>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (isIntersecting) {
            crossing.add(target);
          } else {
            crossing.delete(target);
          }
        }
        const [first] = crossing;
        const name =
          first instanceof HTMLElement ? first.dataset.plate : undefined;
        const plate = PLATES.find((candidate) => candidate === name);
        if (plate) {
          setCurrent(plate);
        } else if (window.scrollY < window.innerHeight / 2) {
          // At the top of a phone, the drawing itself is in the middle.
          setCurrent("hero");
        }
      },
      // Below the drawing on phones, the middle of the window on computers.
      { rootMargin: "-55% 0px -44% 0px" }
    );
    for (const element of page.current?.querySelectorAll("[data-plate]") ??
      []) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [page]);
  return current;
};

const Landing = () => {
  const { isReal } = useLandingSource();
  const page = useRef<HTMLElement>(null);
  const plate = useCurrentPlate(page);
  const [picked, setPicked] = useState<SimulatedFault>("none");
  const [report, setReport] = useState<Report | null>(null);

  const suspects = plate === "fault" && report ? suspectParts(report) : [];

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
    <main ref={page} className="flex flex-1 flex-col">
      <div className="lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <HeroTitle isReal={isReal} className="lg:col-start-1" />
        {/* On phones the drawing sticks across the plates below the title. */}
        <div className="contents lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:block lg:border-l-2 lg:border-rule">
          <Stage
            manual={manual}
            isReal={isReal}
            focus={plate === "rest" ? "stick-left" : (suspects[0] ?? null)}
            suspects={suspects}
            compact={plate === "rest"}
            className="sticky top-0 z-10 h-[40svh] lg:h-svh"
          />
        </div>
        <HeroOffer isReal={isReal} className="lg:col-start-1" />
        <RestSection
          active={plate === "rest"}
          manual={manual}
          isReal={isReal}
          className="lg:col-start-1 lg:border-t-2 lg:border-rule"
        />
        <FaultSection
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
