import { cn } from "cn";

/** "Fig. 1  Title", like the captions in a printed manual. */
export const FigureCaption = ({
  figure,
  children,
  className,
}: {
  figure: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <p
    data-slot="figure-caption"
    className={cn("flex items-baseline gap-2 text-sm", className)}
  >
    <span className="type-plate text-xs whitespace-nowrap">Fig. {figure}</span>
    <span className="min-w-0">{children}</span>
  </p>
);
