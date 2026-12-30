import { rememberModel, useSourceStore } from "@lab/controller/browser-manager";
import type { SimulatedFault } from "@lab/controller/sources/faults";
import { useControllerStore } from "@lab/controller/store";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import { CompatibilitySection } from "@/components/landing/compatibility-section";
import {
  FaultBlock,
  examplePick,
  pickFault,
} from "@/components/landing/fault-block";
import { Facts, Hero } from "@/components/landing/hero";
import { HowSection } from "@/components/landing/how-section";
import { LandingFooter } from "@/components/landing/landing-footer";
import { RepairSection } from "@/components/landing/repair-section";
import { RestBlock } from "@/components/landing/rest-block";
import { Stage } from "@/components/landing/stage";
import { ToolsSection } from "@/components/landing/tools-section";
import { TrySection } from "@/components/landing/try-section";
import {
  manual,
  useLandingSource,
} from "@/components/landing/use-landing-source";
import { useTravelingStage } from "@/components/landing/use-traveling-stage";
import { suspectParts } from "@/diagnosis/describe";
import { useMediaQuery } from "@/hooks/use-media-query";
import { pageHead } from "@/lib/page-head";
import { m } from "@/paraglide/messages.js";
import { ControllerStill } from "@/scene/controller-still";
import { sceneModel } from "@/scene/models";

const PLATES = ["hero", "rest", "fault"] as const;
type Plate = (typeof PLATES)[number];

/** The block crossing the middle of the window decides the drawing's role. */
const useCurrentPlate = (page: RefObject<HTMLElement | null>) => {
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
  return [current, setCurrent] as const;
};

/** Primitives, so a new battery reading does not render the page. */
const useConnectedController = () => {
  const name = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info.name : null
  );
  const model = useControllerStore(({ connection }) =>
    connection.status === "connected" ? connection.info.model : null
  );
  return { model, name };
};

/** Follows the visitor's own controller, when it has a drawing. */
const useModel = () => {
  const [model, setModel] = useState(() => useSourceStore.getState().model);
  useEffect(
    () =>
      useControllerStore.subscribe(({ connection }, previous) => {
        if (
          connection !== previous.connection &&
          connection.status === "connected" &&
          connection.info.source !== "simulator"
        ) {
          const drawn = sceneModel(connection.info.model);
          if (drawn) {
            setModel(drawn.id);
          }
        }
      }),
    []
  );
  useEffect(() => {
    manual.setModel(model);
    // The other pages simulate the controller chosen here.
    rememberModel(model);
  }, [model]);
  return [model, setModel] as const;
};

const Landing = () => {
  const page = useRef<HTMLElement>(null);
  const main = useRef<HTMLDivElement>(null);
  const pinned = useRef<HTMLDivElement>(null);
  const [plate, setPlate] = useCurrentPlate(page);
  const isWide = useMediaQuery("(min-width: 64rem)", true);

  const [model, setModel] = useModel();
  const [chosen, setChosen] = useState(() => examplePick(model));
  const [written, setWritten] = useState(true);
  // Another controller, another test: same fault, when this one can have it.
  const picked =
    chosen.model === model
      ? chosen
      : (chosen.isExample && examplePick(model)) ||
        pickFault(chosen.fault, model);
  if (picked !== chosen) {
    setChosen(picked);
  }

  const demonstrating = plate === "fault" && !picked.isExample;
  const { isReal } = useLandingSource(demonstrating);
  const { name: realName, model: realModel } = useConnectedController();
  // The simulated fault is never drawn on somebody's own controller.
  const suspects =
    plate === "fault" && written && !isReal ? suspectParts(picked.report) : [];

  useEffect(() => {
    const faults: Record<Plate, SimulatedFault> = {
      fault: picked.fault,
      hero: "none",
      rest: "stick-drift",
    };
    manual.setFault(faults[plate]);
  }, [picked.fault, plate]);

  const isPinned = !isWide && plate !== "hero";
  const stage = useTravelingStage(
    isPinned ? pinned : main,
    <Stage
      model={model}
      onPick={setModel}
      isReal={isReal}
      focus={plate === "rest" ? "stick-left" : (suspects[0] ?? null)}
      suspects={suspects}
      compact={isPinned}
    />
  );

  const still = (
    <ControllerStill
      model={model}
      className="absolute inset-0 m-auto size-full p-4"
    />
  );

  return (
    <main ref={page} className="flex flex-1 flex-col">
      {stage}
      <div className="lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <Hero isReal={isReal} className="lg:col-start-1" />
        <div className="border-rule max-lg:border-t-2 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:border-l-2">
          <div
            ref={main}
            className="relative h-[44svh] min-h-80 bg-background lg:sticky lg:top-0 lg:h-svh"
          >
            {/* Stands in until the drawing arrives, and while it is away. */}
            {still}
          </div>
        </div>
        <Facts className="lg:col-start-1" />
        <HowSection model={model} className="lg:col-start-1" />
        <TrySection
          slot={pinned}
          still={still}
          className="lg:col-start-1"
          rest={
            <RestBlock
              isReal={isReal}
              subject={isReal ? `real:${realName}` : `simulated:${model}`}
              active={plate === "rest"}
              onEngage={() => setPlate("rest")}
            />
          }
          fault={
            <FaultBlock
              picked={picked}
              onPick={(fault) => setChosen(pickFault(fault, model))}
              onWritten={setWritten}
            />
          }
        />
      </div>
      <RepairSection />
      <ToolsSection />
      <CompatibilitySection
        suggested={
          isReal && realModel && !sceneModel(realModel) ? "other" : model
        }
      />
      <LandingFooter />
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
