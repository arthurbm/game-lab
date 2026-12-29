import { buttonVariants } from "@lab/ui/components/button";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";

import { m } from "@/paraglide/messages.js";

const REPOSITORY = "https://github.com/arthurbm/game-lab";

export const Closing = () => (
  <>
    <section
      aria-labelledby="end-title"
      className="flex flex-col items-start gap-6 border-t-2 border-rule paper-grid px-4 py-16 sm:px-8 lg:py-28"
    >
      <h2
        id="end-title"
        className="type-poster text-[clamp(3rem,13vw,9rem)] text-balance"
      >
        {m.landing_end_title()}
      </h2>
      <p className="max-w-prose text-lg leading-relaxed">
        {m.landing_end_text()}
      </p>
      <Link
        to="/test"
        className={cn(
          buttonVariants({ size: "lg" }),
          "h-12 px-5 text-base font-semibold"
        )}
      >
        {m.landing_cta_start()}
      </Link>
    </section>
    <footer className="flex flex-wrap gap-x-6 gap-y-2 border-t border-rule px-4 py-4 text-sm sm:px-8">
      <a href={REPOSITORY} className="underline underline-offset-4">
        {m.landing_end_source()}
      </a>
      <a
        href="/models/ATTRIBUTION.txt"
        className="underline underline-offset-4"
      >
        {m.landing_end_credits()}
      </a>
      <p className="text-muted-foreground">{m.landing_end_disclaimer()}</p>
    </footer>
  </>
);
