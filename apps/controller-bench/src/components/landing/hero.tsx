import { buttonVariants } from "@lab/ui/components/button";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ClockIcon, GlobeIcon, LockIcon } from "lucide-react";

import { m } from "@/paraglide/messages.js";

const CTA =
  "h-12 min-w-0 px-1.5 text-base font-semibold whitespace-normal leading-tight text-center sm:px-5";
const FIRST = cn(buttonVariants({ size: "lg" }), CTA);
const SECOND = cn(buttonVariants({ size: "lg", variant: "outline" }), CTA);

/** What the page is for, before anything asks to be touched. */
export const Hero = ({
  isReal,
  className,
}: {
  isReal: boolean;
  className?: string;
}) => (
  <header
    data-plate="hero"
    className={cn(
      "@container flex min-w-0 flex-col justify-center gap-4 px-4 py-5 sm:gap-7 sm:px-8 sm:py-10 lg:min-h-[calc(100svh-11rem)]",
      className
    )}
  >
    <h1 className="type-poster text-[clamp(3rem,18cqw,11rem)] text-balance">
      {m.landing_hero_title()}
    </h1>
    <p className="max-w-[36rem] text-[1.0625rem] leading-normal text-pretty sm:text-xl sm:leading-relaxed">
      {m.landing_hero_text()}
    </p>
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
        <Link to="/test" className={FIRST}>
          {m.landing_cta_mine()}
        </Link>
        {isReal ? (
          <Link to="/bench" className={SECOND}>
            {m.landing_cta_bench()}
          </Link>
        ) : (
          <a href="#try" className={SECOND}>
            {m.landing_cta_demo()}
          </a>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{m.landing_hero_free()}</p>
    </div>
  </header>
);

const FACTS = [
  { icon: ClockIcon, text: m.landing_fact_time },
  { icon: GlobeIcon, text: m.landing_fact_install },
  { icon: LockIcon, text: m.landing_fact_private },
];

export const Facts = ({ className }: { className?: string }) => (
  <ul
    data-plate="hero"
    className={cn(
      "grid grid-cols-3 border-t border-rule text-sm font-semibold sm:text-base",
      className
    )}
  >
    {FACTS.map(({ icon: Icon, text }) => (
      <li
        key={text()}
        className="flex min-h-12 items-center justify-center gap-2 px-2 py-2 text-center leading-tight not-last:border-r not-last:border-rule sm:min-h-14"
      >
        <Icon aria-hidden className="size-4 shrink-0 max-sm:hidden" />
        {text()}
      </li>
    ))}
  </ul>
);
