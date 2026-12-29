import { FigureCaption } from "@lab/ui/components/manual/figure-caption";
import { cn } from "cn";

/** One numbered plate of the manual. */
export const LandingSection = ({
  ref,
  id,
  figure,
  caption,
  title,
  children,
  className,
}: {
  ref?: React.Ref<HTMLElement>;
  id: string;
  figure: string;
  caption: string;
  title: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <section
    ref={ref}
    id={id}
    aria-labelledby={`${id}-title`}
    className={cn(
      "@container flex min-w-0 scroll-mt-[40svh] flex-col gap-6 px-4 py-14 sm:px-8 lg:scroll-mt-0 lg:py-24",
      className
    )}
  >
    <FigureCaption figure={figure}>{caption}</FigureCaption>
    <h2
      id={`${id}-title`}
      className="type-poster text-[clamp(2.75rem,11cqw,6rem)] text-balance"
    >
      {title}
    </h2>
    {children}
  </section>
);
