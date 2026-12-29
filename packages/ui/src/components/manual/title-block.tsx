import { cn } from "cn";

/** The sheet's identification block. Children: TitleCell. */
export const TitleBlock = ({
  className,
  ...props
}: React.ComponentProps<"dl">) => (
  <dl
    data-slot="title-block"
    className={cn(
      "grid gap-px border border-rule bg-rule [&>*]:bg-background",
      className
    )}
    {...props}
  />
);

export const TitleCell = ({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) => (
  <div className={cn("min-w-0 px-2 py-1.5", className)}>
    <dt className="text-xs leading-tight text-muted-foreground">{label}</dt>
    <dd className="text-sm leading-snug font-semibold wrap-anywhere">
      {children}
    </dd>
  </div>
);
