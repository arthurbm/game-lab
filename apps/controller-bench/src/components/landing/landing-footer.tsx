import { m } from "@/paraglide/messages.js";

const REPOSITORY = "https://github.com/arthurbm/game-lab";
const LINK =
  "inline-flex min-h-9 items-center underline underline-offset-4 hover:text-signal-ink";

export const LandingFooter = () => (
  <footer className="flex flex-wrap items-center gap-x-6 gap-y-1 border-t-2 border-rule px-4 py-4 text-sm sm:px-8">
    <a href={REPOSITORY} className={LINK}>
      {m.landing_end_source()}
    </a>
    <a href="/models/ATTRIBUTION.txt" className={LINK}>
      {m.landing_end_credits()}
    </a>
    <p className="text-muted-foreground">{m.landing_end_disclaimer()}</p>
  </footer>
);
