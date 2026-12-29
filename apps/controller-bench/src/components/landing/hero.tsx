import { buttonVariants } from "@lab/ui/components/button";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";

import { m } from "@/paraglide/messages.js";

const CTA = "h-12 px-5 text-base font-semibold";
const FIRST = cn(buttonVariants({ size: "lg" }), CTA);
const SECOND = cn(buttonVariants({ size: "lg", variant: "outline" }), CTA);

/** With a controller in hand, testing comes first. Without one, looking does. */
const Actions = ({ isReal }: { isReal: boolean }) =>
  isReal ? (
    <>
      <Link to="/test" className={FIRST}>
        {m.landing_cta_start()}
      </Link>
      <Link to="/bench" className={SECOND}>
        {m.landing_cta_bench()}
      </Link>
    </>
  ) : (
    <>
      <a href="#rest" className={FIRST}>
        {m.landing_cta_explore()}
      </a>
      <Link to="/bench" className={SECOND}>
        {m.landing_cta_mine()}
      </Link>
    </>
  );

/** The title and what to do with the drawing, which comes right after on phones. */
export const HeroTitle = ({
  isReal,
  className,
}: {
  isReal: boolean;
  className?: string;
}) => (
  <header
    data-plate="hero"
    className={cn(
      "@container flex min-w-0 flex-col justify-end gap-4 px-4 pt-6 pb-5 sm:gap-6 sm:px-8 lg:min-h-[52svh] lg:pb-4",
      className
    )}
  >
    <h1 className="type-poster text-[clamp(3rem,18cqw,11rem)] text-balance">
      {m.landing_hero_title()}
    </h1>
    <p className="max-w-[34rem] border-l-4 border-signal pl-3 text-base leading-relaxed text-pretty">
      {isReal ? m.landing_hero_live() : m.landing_hero_play()}
    </p>
  </header>
);

export const HeroOffer = ({
  isReal,
  className,
}: {
  isReal: boolean;
  className?: string;
}) => (
  <section
    data-plate="hero"
    className={cn(
      "flex min-w-0 flex-col gap-6 px-4 pt-8 pb-12 sm:px-8 lg:min-h-[calc(48svh-7rem)] lg:pt-4",
      className
    )}
  >
    <p className="max-w-[34rem] text-lg leading-relaxed text-pretty sm:text-xl">
      {m.landing_hero_text()}
    </p>
    <div className="flex flex-wrap gap-3">
      <Actions isReal={isReal} />
    </div>
  </section>
);
