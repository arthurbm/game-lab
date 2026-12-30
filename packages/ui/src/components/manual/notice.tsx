import { cn } from "cn";

const STRIPES = {
  note: "text-rule",
  attention: "text-signal",
  danger: "text-fault",
} as const;

/** A notice with a hatched stripe, for what the reader must not skip. */
export const Notice = ({
  kind = "note",
  title,
  children,
  actions,
  aside,
  className,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  kind?: keyof typeof STRIPES;
  title: React.ReactNode;
  actions?: React.ReactNode;
  /** Another way out: beside the text where there is room, below it otherwise. */
  aside?: React.ReactNode;
}) => (
  <section
    data-slot="notice"
    className={cn(
      "grid grid-cols-[auto_minmax(0,1fr)] border-2 border-rule bg-card text-card-foreground",
      className
    )}
    {...props}
  >
    <div
      aria-hidden
      className={cn("w-4 border-r-2 border-rule hatch sm:w-6", STRIPES[kind])}
    />
    <div className={cn("p-4 sm:p-5", aside && "@container")}>
      <div className="flex flex-col gap-3 @5xl:flex-row @5xl:gap-8">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h2 className="type-plate text-lg text-balance sm:text-xl">
            {title}
          </h2>
          <div className="flex max-w-prose flex-col gap-2 text-base leading-relaxed">
            {children}
          </div>
          {actions ? (
            <div className="flex flex-wrap gap-2">{actions}</div>
          ) : null}
        </div>
        {aside ? <div className="min-w-0 @5xl:flex-1">{aside}</div> : null}
      </div>
    </div>
  </section>
);
