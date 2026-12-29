import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { cn } from "cn";

/** One numbered plate of the manual: what it shows, its title and one sentence. */
export const LandingSection = ({
  id,
  figure,
  caption,
  title,
  text,
  plate,
  children,
  className,
}: {
  id: string;
  figure: string;
  caption: string;
  title: string;
  text: string;
  /** The role of the drawing while the heading is being read. */
  plate?: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section
    id={id}
    aria-labelledby={`${id}-title`}
    className={cn(
      "@container flex min-w-0 flex-col gap-6 border-t-2 border-rule px-4 py-10 sm:px-8 sm:py-14 lg:gap-8 lg:py-20",
      className
    )}
  >
    <div data-plate={plate} className="flex flex-col gap-3 sm:gap-4">
      <FigureCaption figure={figure}>{caption}</FigureCaption>
      <h2
        id={`${id}-title`}
        className="type-poster text-[clamp(2.5rem,10cqw,5.5rem)] text-balance"
      >
        {title}
      </h2>
      <p className="max-w-[38rem] text-base leading-relaxed text-pretty sm:text-lg">
        {text}
      </p>
    </div>
    {children}
  </section>
);
